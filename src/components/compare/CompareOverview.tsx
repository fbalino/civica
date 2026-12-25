import { SourceDot } from "@/components/SourceDot";
import { GovernmentTaxonomyBlock } from "@/components/GovernmentTaxonomyBlock";
import { formatGdp } from "@/lib/data/format-gdp";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { formatGovernmentType } from "@/lib/text/clean";
import type { getGovernmentStructure } from "@/lib/db/queries-government";
import type { GovernmentClassification } from "@/lib/government-taxonomy";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import { FactValueDot } from "@/components/factbook/FactValueDot";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import { CompareColumnHeader } from "./CompareColumnHeader";
import { formatPublicNumber } from "@/lib/i18n/presentation";

/**
 * Shared population/large-number formatter. Exported so the /compare
 * picker cards and the overview row format the same resolver-canonical
 * value identically — otherwise the picker and the table below it
 * disagree on a country's population.
 */
export function formatNumber(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return formatPublicNumber(n);
}

interface Jurisdiction {
  slug: string;
  name: string;
  iso2: string | null;
  population: number | null;
  gdpBillions: number | null;
  areaSqKm: number | null;
  languages: string | null;
  currency: string | null;
  capital: string | null;
  governmentType: string | null;
  governmentTypeDetail: string | null;
  continent: string | null;
  governmentClassification?: GovernmentClassification | null;
}

interface CompareOverviewProps {
  countries: Array<{
    jurisdiction: Jurisdiction;
    govStructure: Awaited<ReturnType<typeof getGovernmentStructure>>;
    seriesColor: string;
    /**
     * Phase F.4 — resolver outputs keyed by fact-key for this country.
     * When a fact has a `canonical` row, the row is rendered with a
     * `<FactValueDot>` next to the value so the alternates panel is one
     * click away. When absent (e.g. capital not yet synced), we fall
     * back to the legacy `jurisdictions` cache value with no dot.
     */
    facts?: Record<string, ResolverOutput>;
  }>;
}

const isQid = (name: string) => /^Q\d+$/.test(name);

function extractLeader(
  gs: Awaited<ReturnType<typeof getGovernmentStructure>>,
  officeType: "head_of_state" | "head_of_government"
): string | null {
  const term = gs.currentTerms.find(
    (t) =>
      gs.offices.find((o) => o.id === t.term.officeId)?.officeType ===
        officeType && !isQid(t.person.name)
  );
  return term?.person.name ?? null;
}

interface Row {
  label: string;
  values: (string | null)[];
  source?: string;
  /** Civica's retrieval date for `source`, when one is recorded. */
  sourceRetrievedAt?: string;
  /** Replaces "No source record" when the value is Civica's own label. */
  sourceNote?: string;
  /**
   * Phase F.4 — when set, we look up `facts[factKey]` per country and
   * render a `<FactValueDot>` for any column where the resolver
   * returned a canonical row.
   */
  factKey?: string;
}

/**
 * Phase F.4 — resolver canonical takes precedence over the legacy
 * `jurisdictions` cache when both exist. Mirrors the public-API
 * contract at /api/v1/countries/[code].
 */
function resolverText(facts: Record<string, ResolverOutput> | undefined, factKey: string): string | null {
  return facts?.[factKey]?.canonical?.factValue ?? null;
}
function resolverNumber(facts: Record<string, ResolverOutput> | undefined, factKey: string): number | null {
  return facts?.[factKey]?.canonical?.factValueNumeric ?? null;
}

export function CompareOverview({ countries }: CompareOverviewProps) {
  if (countries.length === 0) return null;

  // Resolved values per country — resolver canonical → legacy cache.
  const resolved = countries.map((c) => {
    const f = c.facts;
    const popN = resolverNumber(f, "population_total") ?? c.jurisdiction.population;
    const gdpN = resolverNumber(f, "gdp_ppp_usd_billions") ?? c.jurisdiction.gdpBillions;
    const areaN = resolverNumber(f, "area_total_km2") ?? c.jurisdiction.areaSqKm;
    const cap = resolverText(f, "capital") ?? c.jurisdiction.capital;
    const langs = resolverText(f, "official_languages") ?? c.jurisdiction.languages;
    const curr = resolverText(f, "currency_code") ?? c.jurisdiction.currency;
    return { popN, gdpN, areaN, cap, langs, curr };
  });

  const rows: Row[] = [
    {
      label: "Capital",
      values: resolved.map((r) => r.cap),
      factKey: "capital",
    },
    {
      label: "Continent",
      values: countries.map((c) => c.jurisdiction.continent),
      // Civica folds the CIA's eleven regions into continents.
      sourceNote: "Civica grouping",
    },
    {
      label: "Population",
      values: resolved.map((r) => (r.popN != null ? formatNumber(r.popN) : null)),
      factKey: "population_total",
    },
    {
      label: "GDP (PPP)",
      values: resolved.map((r) =>
        formatGdp(r.gdpN != null ? r.gdpN * 1_000_000_000 : null),
      ),
      factKey: "gdp_ppp_usd_billions",
    },
    {
      label: "Area",
      values: resolved.map((r) =>
        r.areaN != null ? `${formatPublicNumber(r.areaN)} km²` : null,
      ),
      factKey: "area_total_km2",
    },
    {
      label: "Languages",
      values: resolved.map((r) => r.langs),
      factKey: "official_languages",
    },
    {
      label: "Currency",
      values: resolved.map((r) => r.curr),
      factKey: "currency_code",
    },
    {
      label: "Government",
      values: countries.map((c) =>
        formatGovernmentType(
          c.jurisdiction.governmentTypeDetail ?? c.jurisdiction.governmentType
        )
      ),
      source: "cia_factbook",
      sourceRetrievedAt: CIA_FACTBOOK_RETRIEVED_AT,
    },
    {
      label: "Head of State",
      values: countries.map((c) => extractLeader(c.govStructure, "head_of_state")),
      source: "wikidata",
    },
    {
      label: "Head of Government",
      values: countries.map((c) => extractLeader(c.govStructure, "head_of_government")),
      source: "wikidata",
    },
  ];

  const colCount = countries.length;
  const gridColumns = `140px repeat(${colCount}, minmax(160px, 1fr))`;

  return (
    <div style={{ overflowX: "auto" }}>
      <div
        className="compare-overview-grid"
        style={{
          display: "grid",
          gridTemplateColumns: gridColumns,
          gap: 1,
          background: "var(--color-surface-secondary)",
          borderRadius: "var(--radius-sm)",
          overflow: "hidden",
          minWidth: 140 + colCount * 180,
        }}
      >
        <div style={{ background: "var(--color-surface-secondary)", padding: 16 }} />
        {countries.map((c) => (
          <div
            key={c.jurisdiction.slug}
            style={{ background: "var(--color-surface-secondary)", padding: 16 }}
          >
            <CompareColumnHeader
              slug={c.jurisdiction.slug}
              name={c.jurisdiction.name}
              iso2={c.jurisdiction.iso2}
              seriesColor={c.seriesColor}
            />
          </div>
        ))}

        {rows.map((row) => {
          const hasAny = row.values.some((v) => v != null);
          if (!hasAny) return null;

          return [
            <div
              key={`${row.label}-label`}
              style={{
                background: "var(--color-surface-primary)",
                padding: 16,
                display: "flex",
                alignItems: "center",
              }}
            >
              <span
                style={{
                  fontFamily: "var(--font-body)",
                  fontWeight: "var(--font-weight-medium)",
                  fontSize: "var(--text-12)",
                  color: "var(--color-text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "var(--tracking-wide)",
                }}
              >
                {row.label}
              </span>
            </div>,
            ...row.values.map((val, i) => {
              const country = countries[i];
              const fact = row.factKey ? country?.facts?.[row.factKey] : null;
              const hasCanonical = fact?.canonical != null;
              const hasSourceGap = val != null && !hasCanonical && !row.source;
              return (
                <div
                  key={`${row.label}-${i}`}
                  style={{
                    background: "var(--color-surface-primary)",
                    padding: 16,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-body)",
                      fontSize: "var(--text-14)",
                      color: "var(--color-text-primary)",
                      fontWeight: 400,
                      textAlign: "center",
                    }}
                  >
                    {val ?? "No value recorded"}
                  </span>
                  {val && row.factKey && hasCanonical && fact ? (
                    <FactValueDot
                      source={factSourceRefOf(fact, row.factKey)}
                      factLabel={row.label}
                      ariaLabel={`${row.label} ${val}, see sources`}
                    />
                  ) : null}
                  {val && row.source && !hasCanonical && (
                    <SourceDot
                      source={row.source}
                      retrievedAt={row.sourceRetrievedAt ?? null}
                    />
                  )}
                  {hasSourceGap ? (
                    <span className="compare-overview-provenance-gap">
                      {row.sourceNote ?? "No source record"}
                    </span>
                  ) : null}
                </div>
              );
            }),
          ];
        })}

        {/* Government taxonomy block row — full-width per column */}
        <div
          style={{
            background: "var(--color-surface-primary)",
            padding: 16,
            display: "flex",
            alignItems: "flex-start",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-body)",
              fontWeight: "var(--font-weight-medium)",
              fontSize: "var(--text-12)",
              color: "var(--color-text-muted)",
              textTransform: "uppercase",
              letterSpacing: "var(--tracking-wide)",
            }}
          >
            Taxonomy
          </span>
        </div>
        {countries.map((c) => (
          <div
            key={`taxonomy-${c.jurisdiction.slug}`}
            style={{
              background: "var(--color-surface-primary)",
              padding: 16,
              display: "flex",
              alignItems: "flex-start",
            }}
          >
            <GovernmentTaxonomyBlock
              classification={c.jurisdiction.governmentClassification}
              compact
              showTitle={false}
              showNote={false}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
