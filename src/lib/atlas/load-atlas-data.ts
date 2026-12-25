import { and, asc, desc, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { toIso } from "@/lib/db/rows";
import { countryFacts, jurisdictions, sources } from "@/lib/db/schema";
import { formatGovernmentDisplay } from "@/lib/text/clean";
import { readCachedFieldFromRow } from "@/lib/factbook/reconcile/api";
import { jurisdictionStatusLabel } from "@/lib/jurisdictions/status-presentation";
import type {
  AtlasCountry,
  AtlasLayerData,
  AtlasLayerSource,
  AtlasLayerValues,
} from "./types";

const CONTINENT_TO_REGION: Record<string, string> = {
  "North America": "Americas",
  "South America": "Americas",
  "Central America": "Americas",
  Europe: "Europe",
  Africa: "Africa",
  Asia: "Asia",
  Oceania: "Oceania",
  Antarctica: "Oceania",
};

function formatPop(n: number | null): string {
  if (!n) return "—";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(0)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString();
}

/**
 * Every map-eligible sovereign state (populated, with an ISO alpha-3 code),
 * largest population first. Capital and population come from the canonical
 * fact cache on the jurisdiction row.
 */
export async function loadAtlasCountries(): Promise<AtlasCountry[]> {
  const rows = await db
    .select({
      slug: jurisdictions.slug,
      name: jurisdictions.name,
      iso2: jurisdictions.iso2,
      iso3: jurisdictions.iso3,
      continent: jurisdictions.continent,
      capital: jurisdictions.capital,
      population: jurisdictions.population,
      governmentType: jurisdictions.governmentType,
      governmentTypeDetail: jurisdictions.governmentTypeDetail,
      type: jurisdictions.type,
      statusSourceIds: jurisdictions.statusSourceIds,
      statusReviewedAt: jurisdictions.statusReviewedAt,
      statusNote: jurisdictions.statusNote,
      administeringJurisdictionIso3:
        jurisdictions.administeringJurisdictionIso3,
      statusDisputed: jurisdictions.statusDisputed,
    })
    .from(jurisdictions)
    .where(
      sql`${jurisdictions.type} = 'sovereign_state'
        AND ${jurisdictions.population} IS NOT NULL
        AND ${jurisdictions.population} > 0
        AND ${jurisdictions.iso3} IS NOT NULL
        AND LOWER(${jurisdictions.name}) <> 'none'`,
    )
    .orderBy(desc(jurisdictions.population), asc(jurisdictions.name));
  return rows.map((row) => {
    const government = formatGovernmentDisplay(
      row.governmentTypeDetail || row.governmentType,
      row.name,
    );
    return {
      id: row.iso3!.toLowerCase(),
      slug: row.slug,
      iso2: row.iso2,
      name: row.name,
      region: CONTINENT_TO_REGION[row.continent || ""] || row.continent || "—",
      gov: government.label,
      govDetail: government.detail ?? null,
      capital: readCachedFieldFromRow(row, "capital") || "—",
      pop: formatPop(readCachedFieldFromRow(row, "population_total")),
      status: jurisdictionStatusLabel(row),
    };
  });
}

function defaultAtlasLayerSources(
  sourceById?: Map<
    string,
    { id: string; name: string; baseUrl: string | null; lastSyncAt: Date | null }
  >,
): Record<"regime" | "income", AtlasLayerSource> {
  const build = (
    sourceId: "vdem" | "world_bank",
    sourceName: string,
    sourceUrl: string,
  ): AtlasLayerSource => {
    const source = sourceById?.get(sourceId);
    return {
      sourceId,
      sourceName: source?.name ?? sourceName,
      sourceUrl: source?.baseUrl ?? sourceUrl,
      lastSyncedAt: toIso(source?.lastSyncAt),
      upstreamVintageLabel: null,
      asOf: null,
      observedCountries: 0,
    };
  };
  return {
    regime: build(
      "vdem",
      "V-Dem",
      "https://www.v-dem.net/data/the-v-dem-dataset/",
    ),
    income: build(
      "world_bank",
      "World Bank",
      "https://api.worldbank.org/v2",
    ),
  };
}

/** Empty Atlas layer payload for credential-free CI builds without DATABASE_URL. */
export function emptyAtlasLayerData(): AtlasLayerData {
  return {
    values: {},
    sources: defaultAtlasLayerSources(),
  };
}

/** Regime and income observations for every jurisdiction with an ISO code. */
export async function loadAtlasLayerData(): Promise<AtlasLayerData> {
  // jurisdiction id → lower-case iso3 (atlas Country.id space)
  const juris = await db
    .select({ id: jurisdictions.id, iso3: jurisdictions.iso3 })
    .from(jurisdictions)
    .where(sql`${jurisdictions.iso3} IS NOT NULL`);
  const iso3ById = new Map(juris.map((j) => [j.id, j.iso3!.toLowerCase()]));

  const out: Record<string, AtlasLayerValues> = {};
  const ensure = (iso3: string) => {
    let entry = out[iso3];
    if (!entry) {
      entry = { regimeType: null, incomeGroup: null };
      out[iso3] = entry;
    }
    return entry;
  };

  // Every Atlas jurisdiction exists independently of optional research layers.
  // Missing regime or income observations remain explicit nulls.
  for (const jurisdiction of juris) ensure(jurisdiction.iso3!.toLowerCase());

  const sourceRows = await db
    .select({
      id: sources.id,
      name: sources.name,
      baseUrl: sources.baseUrl,
      lastSyncAt: sources.lastSyncAt,
    })
    .from(sources)
    .where(inArray(sources.id, ["vdem", "world_bank"]));
  const sourceById = new Map(sourceRows.map((source) => [source.id, source]));
  const layerSources = defaultAtlasLayerSources(sourceById);

  const factRows = await db
    .select({
      jurisdictionId: countryFacts.jurisdictionId,
      factKey: countryFacts.factKey,
      factValue: countryFacts.factValue,
      sourceId: countryFacts.sourceId,
      sourceUrl: countryFacts.sourceUrl,
      upstreamVintageLabel: countryFacts.upstreamVintageLabel,
      asOf: countryFacts.asOf,
    })
    .from(countryFacts)
    .where(
      and(
        sql`${countryFacts.status} = 'active'`,
        sql`(
          (${countryFacts.factKey} = 'vdem_row' AND ${countryFacts.sourceId} = 'vdem')
          OR
          (${countryFacts.factKey} = 'world_bank_income_group' AND ${countryFacts.sourceId} = 'world_bank')
        )`,
      ),
    );

  for (const row of factRows) {
    if (!row.factValue) continue;
    const iso3 = iso3ById.get(row.jurisdictionId);
    if (!iso3) continue;
    const entry = ensure(iso3);
    const layer =
      row.factKey === "vdem_row"
        ? "regime"
        : row.factKey === "world_bank_income_group"
          ? "income"
          : null;
    if (!layer) continue;

    if (layer === "regime") entry.regimeType = row.factValue;
    else entry.incomeGroup = row.factValue;

    const source = sourceById.get(row.sourceId);
    const layerSource = layerSources[layer];
    layerSource.observedCountries += 1;
    // A layer's active rows should share an upstream release. Keep the first
    // non-empty value as the public layer descriptor; individual country
    // rows remain available in their source-linked profile pages.
    if (!layerSource.upstreamVintageLabel && row.upstreamVintageLabel) {
      layerSource.upstreamVintageLabel = row.upstreamVintageLabel;
    }
    if (!layerSource.asOf && row.asOf) {
      layerSource.asOf = toIso(row.asOf);
    }
    if (source) {
      layerSource.sourceName = source.name;
      layerSource.lastSyncedAt = toIso(source.lastSyncAt);
    }
    if (row.sourceUrl) layerSource.sourceUrl = row.sourceUrl;
  }

  return { values: out, sources: layerSources };
}
