import {
  apiResponse,
  apiError,
  corsOptions,
  withRateLimit,
  CORS_HEADERS,
} from "@/lib/api/helpers";
import { db } from "@/lib/db";
import { getGivenHierarchy } from "@/lib/db/queries-officeholders";
import { publicChamberComposition } from "@/lib/legislatures/chamber-view";
import { buildGovernmentClassificationMap } from "@/lib/db/government-taxonomy";
import { jurisdictions, constitutions } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  getCanonicalFactsForJurisdiction,
  buildApiProvenanceEntry,
  buildApiDataValueStatus,
  type ApiProvenanceEntry,
  type ApiDataValueStatus,
} from "@/lib/factbook/reconcile/api";
import {
  STRUCTURAL_FAMILY_DEPRECATION_HEADERS,
  withStructuralFamilyDeprecation,
} from "@/lib/api/deprecation";
import {
  shapeCountryDetail,
  shapeCountryDetailMeta,
} from "@/lib/api/contract/shapes";
import type { zCountryDetail } from "@/lib/api/contract/schemas";
import type { z } from "zod";
import {
  getFrozenFactsForJurisdiction,
  metadataFromResolutions,
  parseAtlasReadSelection,
} from "@/lib/factbook/read-selection";
import { buildJurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import {
  parsePathContract,
  parseQueryContract,
} from "@/lib/api/request-contract";
import { officesInContract } from "@/lib/api/contract/offices";

type CountryDetailGovernment = z.infer<typeof zCountryDetail>["government"];
type CountryDetailBody = CountryDetailGovernment[string][number];

/**
 * Phase F.4 — public-API provenance map.
 *
 * Each entry maps a flat top-level response field (e.g.
 * `"population"`) to the canonical Phase F fact-key that backs it
 * (e.g. `"population_total"`). The order of this object is the
 * order provenance entries appear in the JSON response.
 *
 * Adding a new reconciled field to the API:
 *   1. Add it here.
 *   2. Read its value into `data` from
 *      `facts[FACT_FIELDS[<flatName>]]?.canonical`.
 *   3. Update API documentation.
 */
const FACT_FIELDS = {
  capital: "capital",
  population: "population_total",
  gdpBillions: "gdp_ppp_usd_billions",
  areaSqKm: "area_total_km2",
  languages: "official_languages",
  currency: "currency_code",
  worldBankRegion: "world_bank_region",
  worldBankIncomeGroup: "world_bank_income_group",
  vdemRow: "vdem_row",
  monarchyStatus: "monarchy_status",
  governmentFormDescription: "government_form_description",
} as const;

type FlatFieldName = keyof typeof FACT_FIELDS;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const rateLimited = await withRateLimit(request);
  if (rateLimited) return withStructuralFamilyDeprecation(rateLimited);

  const errorHeaders = {
    ...CORS_HEADERS,
    ...STRUCTURAL_FAMILY_DEPRECATION_HEADERS,
  };
  const path = await parsePathContract(params, "v1-country-code-params/v1", {
    errorHeaders,
  });
  if (!path.ok) return path.response;
  const query = parseQueryContract(request, "v1-country-detail-query/v1", {
    errorHeaders,
  });
  if (!query.ok) return query.response;

  try {
    const parsedSelection = parseAtlasReadSelection(query.data.as_of);
    if (!parsedSelection.selection)
      return withStructuralFamilyDeprecation(
        apiError(parsedSelection.error, 400),
      );
    const selection = parsedSelection.selection;
    const { code } = path.data;
    const lookup = code;

    const results = await db
      .select()
      .from(jurisdictions)
      .where(
        sql`(LOWER(${jurisdictions.slug}) = ${lookup} OR LOWER(${jurisdictions.iso2}) = ${lookup} OR LOWER(${jurisdictions.iso3}) = ${lookup})`,
      )
      .limit(1);

    const country = results[0];
    if (!country) {
      return withStructuralFamilyDeprecation(
        apiError("Country not found.", 404),
      );
    }
    // Run up to 4 independent reads together (bounded by SERVERLESS_DB_MAX_CONCURRENT_REQUESTS).
    const factKeys = Object.values(FACT_FIELDS);
    const [classificationMap, hierarchy, constitutionResults, factRead] =
      await Promise.all([
        buildGovernmentClassificationMap([country]),
        getGivenHierarchy(country),
        db
          .select({
            year: constitutions.year,
            yearUpdated: constitutions.yearUpdated,
          })
          .from(constitutions)
          .where(eq(constitutions.jurisdictionId, country.id))
          .limit(1),
        selection.mode === "vintage"
          ? getFrozenFactsForJurisdiction(
              country.id,
              factKeys,
              selection.asOf,
            ).then((frozen) => ({ kind: "vintage" as const, frozen }))
          : getCanonicalFactsForJurisdiction(country.id, factKeys).then(
              (resolutions) => ({ kind: "live" as const, resolutions }),
            ),
      ]);

    const { bodies, offices, terms, heldOffices, compositions } = hierarchy;
    const frozen = factRead.kind === "vintage" ? factRead.frozen : null;
    if (frozen && !frozen.exists)
      return withStructuralFamilyDeprecation(
        apiError("The requested immutable vintage is unavailable.", 400),
      );
    const facts =
      factRead.kind === "vintage"
        ? factRead.frozen.resolutions
        : factRead.resolutions;
    const selectionMetadata = metadataFromResolutions(
      selection,
      facts,
      frozen ?? undefined,
    );
    const liveFallback = selection.mode === "live";

    /**
     * For each flat field, prefer the resolver's canonical value
     * over the legacy `jurisdictions` cache when both exist. The
     * cache is eventually-consistent; the resolver IS the source
     * of truth.
     */
    function resolverValueFor(field: FlatFieldName): {
      text: string | null;
      numeric: number | null;
    } {
      const out = facts[FACT_FIELDS[field]];
      const row = out?.canonical;
      if (!row) return { text: null, numeric: null };
      return {
        text: row.factValue,
        numeric: row.factValueNumeric,
      };
    }

    const popResolver = resolverValueFor("population");
    const gdpResolver = resolverValueFor("gdpBillions");
    const areaResolver = resolverValueFor("areaSqKm");
    const capitalResolver = resolverValueFor("capital");
    const languagesResolver = resolverValueFor("languages");
    const currencyResolver = resolverValueFor("currency");
    const wbRegionResolver = resolverValueFor("worldBankRegion");
    const wbIncomeResolver = resolverValueFor("worldBankIncomeGroup");
    const vdemRowResolver = resolverValueFor("vdemRow");
    const monarchyResolver = resolverValueFor("monarchyStatus");
    const govFormResolver = resolverValueFor("governmentFormDescription");

    const flatValues: Record<FlatFieldName, string | number | null> = {
      capital: capitalResolver.text ?? (liveFallback ? country.capital : null),
      population:
        popResolver.numeric != null
          ? Math.round(popResolver.numeric)
          : liveFallback
            ? country.population
            : null,
      gdpBillions:
        gdpResolver.numeric ?? (liveFallback ? country.gdpBillions : null),
      areaSqKm:
        areaResolver.numeric != null
          ? Math.round(areaResolver.numeric)
          : liveFallback
            ? country.areaSqKm
            : null,
      languages:
        languagesResolver.text ?? (liveFallback ? country.languages : null),
      currency:
        currencyResolver.text ?? (liveFallback ? country.currency : null),
      worldBankRegion: wbRegionResolver.text,
      worldBankIncomeGroup: wbIncomeResolver.text,
      vdemRow: vdemRowResolver.text,
      monarchyStatus: monarchyResolver.text,
      governmentFormDescription: govFormResolver.text,
    };

    /**
     * Build the provenance block — one entry per flat field where
     * the resolver returned a canonical row. Fields with no
     * canonical row (rare; means we have zero sources for that
     * fact) are omitted from `provenance` entirely.
     */
    const provenance: Record<string, ApiProvenanceEntry> = {};
    const valueStatus: Record<string, ApiDataValueStatus> = {};
    for (const [flatField, factKey] of Object.entries(FACT_FIELDS) as Array<
      [FlatFieldName, string]
    >) {
      const out = facts[factKey];
      valueStatus[flatField] = buildApiDataValueStatus(
        out,
        flatValues[flatField],
      );
      if (!out) continue;
      const entry = buildApiProvenanceEntry(
        factKey,
        out,
        // A published vintage keeps the label it was cut with.
        selection.mode === "vintage" ? (stored) => stored : undefined,
      );
      if (entry) provenance[flatField] = entry;
    }

    const branches = bodies.reduce<CountryDetailGovernment>((acc, body) => {
      const branch = body.branch ?? "other";
      if (!acc[branch]) acc[branch] = [];

      const bodyOffices = officesInContract(body.id, { offices, terms, heldOffices });

      const { partyComposition, parties } = publicChamberComposition(
        compositions.get(body.id),
      );

      const entry: CountryDetailBody = {
        id: body.id,
        name: body.name,
        type: body.bodyType,
        chamberType: body.chamberType,
        totalSeats: body.totalSeats,
        offices: bodyOffices,
        partyComposition:
          body.branch === "legislative" ? partyComposition : undefined,
        parties: parties.length > 0 ? parties : undefined,
      };
      acc[branch].push(entry);

      return acc;
    }, {});

    return withStructuralFamilyDeprecation(
      apiResponse({
        data: shapeCountryDetail({
          slug: country.slug,
          name: country.name,
          iso2: country.iso2,
          iso3: country.iso3,
          continent: country.continent,
          // ── Reconciled flat fields. Resolver canonical takes
          // precedence over the `jurisdictions` cache; cache is the
          // back-compat fallback for fields the resolver doesn't
          // cover yet.
          capital: flatValues.capital as string | null,
          population: flatValues.population as number | null,
          gdpBillions: flatValues.gdpBillions as number | null,
          areaSqKm: flatValues.areaSqKm as number | null,
          languages: flatValues.languages as string | null,
          currency: flatValues.currency as string | null,
          democracyIndex: country.democracyIndex,
          // ── Phase F.4 — peer-grouping classifications (new fields).
          worldBankRegion: flatValues.worldBankRegion as string | null,
          worldBankIncomeGroup: flatValues.worldBankIncomeGroup as
            string | null,
          vdemRow: flatValues.vdemRow as string | null,
          monarchyStatus: flatValues.monarchyStatus as string | null,
          governmentFormDescription: flatValues.governmentFormDescription as
            string | null,
          // ── Existing fields ──
          governmentType: country.governmentType,
          governmentTypeDetail: country.governmentTypeDetail,
          governmentClassification: classificationMap.get(country.id) ?? null,
          jurisdictionStatus: buildJurisdictionStatusPresentation(country),
          flagUrl: country.flagUrl,
          constitution: constitutionResults[0] ?? null,
          government: branches,
          // ── Phase F.4 — provenance block keyed by flat field ──
          provenance,
          valueStatus,
        }),
        meta: shapeCountryDetailMeta(selectionMetadata),
      }),
    );
  } catch {
    console.error("[api/v1/countries/[code]] unhandled_route_failure");
    return withStructuralFamilyDeprecation(
      apiError("Internal server error", 500),
    );
  }
}

export async function OPTIONS() {
  return corsOptions();
}
