import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  CompareCountrySelector,
  type SelectedCountryCard,
} from "./CompareCountrySelector";
import { CompareSectionNav } from "./CompareSectionNav";
import {
  CompareOverview,
  formatNumber,
} from "@/components/compare/CompareOverview";
import { GovernanceEvidenceTable } from "@/components/governance-evidence/GovernanceEvidenceTable";
import { Banner } from "@/components/editorial/Banner";
import { CompareChambers } from "@/components/compare/CompareChambers";
import { CompareElections } from "@/components/compare/CompareElections";
import { CompareInternational } from "@/components/compare/CompareInternational";
import { withOg } from "@/lib/og";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { PageHero } from "@/components/PageHero";
import { CompareIndicatorHistory } from "@/components/compare/CompareIndicatorHistory";
import { CompareConditions } from "@/components/compare/CompareConditions";
import { SOURCE_RIGHTS } from "@/lib/rights/manifest";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";
import { parseCountrySlugs } from "@/lib/constitution/slugs";
import { pageHeroArt } from "@/lib/data/page-hero-art";
import "@/app/styles/routes/compare.css";
import "@/components/conditions/conditions-country.css";
import {
  COMPARE_MAX_COUNTRIES,
  COMPARE_MIN_COUNTRIES,
  getComparedCountries,
  getComparisonFacts,
  loadComparison,
  type Comparison,
  type ComparedCountry,
} from "@/lib/compare/load-comparison";

// Request-live: the compared countries are an open-ended query.
export const revalidate = 0;

// Series colors resolve from the global roles in styles/tokens.css.
// No fallback literals — the globals are always present.
const SERIES_VARS = ["var(--series-a)", "var(--series-b)", "var(--series-c)"];

function govShort(g: string | null): string | null {
  if (!g) return null;
  const t = g.toLowerCase();
  if (t.includes("parliamentary")) return "Parliamentary";
  if (t.includes("semi-presidential")) return "Semi-presidential";
  if (t.includes("presidential")) return "Presidential";
  if (t.includes("constitutional monarchy")) return "Const. monarchy";
  if (t.includes("monarchy")) return "Monarchy";
  if (t.includes("one-party")) return "One-party";
  if (t.includes("military")) return "Military";
  return g.length > 20 ? g.slice(0, 20) + "…" : g;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const slugs = parseCountrySlugs(sp?.c, COMPARE_MAX_COUNTRIES);

  // Default (no selection) uses the canonical page-type template. When two or
  // three countries are selected, front-load their names.
  let title = "Compare Countries — Government, Economy & Governance";
  try {
    if (slugs.length > 0) {
      const countries = await getComparedCountries(slugs);
      if (countries.length > 0) {
        title = `${countries.map((c) => c.name).join(" vs. ")} — Compare Countries`;
      }
    }
  } catch {
    /* ignore — fall back to generic title */
  }

  const canonical =
    slugs.length > 0
      ? `https://civicaatlas.org/compare?${slugs.map((s) => `c=${encodeURIComponent(s)}`).join("&")}`
      : "https://civicaatlas.org/compare";

  return {
    title,
    description:
      "Compare any two or three countries side by side: source-native governance evidence, factbook overview, parliamentary chambers, recent elections, and international memberships.",
    alternates: { canonical },
    openGraph: withOg({
      title: `${title} · Civica Atlas`,
      description:
        "Compare source-native governance evidence, chambers, elections, and global memberships for any two or three countries.",
      url: canonical,
    }),
  };
}

const UNAVAILABLE_LABELS: Array<[keyof Comparison, string]> = [
  ["governanceEvidence", "governance evidence"],
  ["governmentStructures", "overview"],
  ["chambers", "chambers"],
  ["memberships", "international memberships"],
  ["indicatorHistories", "longitudinal indicators"],
  ["conditions", "Conditions"],
  ["sources", "source freshness"],
  ["facts", "canonical overview facts"],
];

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const validSlugs = parseCountrySlugs(sp?.c, COMPARE_MAX_COUNTRIES);

  const countriesResult = await captureAtlasSurfaceQuery(() =>
    getComparedCountries(validSlugs),
  );
  const selectedJurisdictions = atlasSurfaceQueryValue(countriesResult) ?? [];
  // The sections exist only once two countries are chosen. One chosen country
  // shows its picker card, which needs its reconciled population.
  const comparison =
    selectedJurisdictions.length >= COMPARE_MIN_COUNTRIES
      ? await loadComparison(selectedJurisdictions)
      : null;
  const factsByJurisdiction =
    atlasSurfaceQueryValue(
      comparison?.facts ?? (await getComparisonFacts(selectedJurisdictions)),
    ) ?? {};

  // Resolver-canonical population (canonical → legacy cache fallback),
  // mirroring CompareOverview's precedence so picker + row agree.
  const resolvedPopulation = (jurisdiction: ComparedCountry): number | null =>
    factsByJurisdiction[jurisdiction.id]?.["population_total"]?.canonical
      ?.factValueNumeric ??
    jurisdiction.population ??
    null;

  const selectedCards = selectedJurisdictions.map(
    (jurisdiction): SelectedCountryCard => {
      // Prefer the pretty-printed BR/CGV regime type label from the taxonomy
      // layer (e.g. "Parliamentary democracy") over the raw DB
      // `government_type` factbook string.
      const popN = resolvedPopulation(jurisdiction);
      return {
        slug: jurisdiction.slug,
        name: jurisdiction.name,
        iso2: jurisdiction.iso2 ?? null,
        status: jurisdiction.jurisdictionStatus,
        governmentType:
          jurisdiction.governmentClassification?.regimeTypeLabel ??
          govShort(jurisdiction.governmentType),
        continent: jurisdiction.continent ?? null,
        populationLabel: popN != null && popN > 0 ? formatNumber(popN) : null,
      };
    },
  );

  const countryLabels = selectedJurisdictions.map((c) => c.name);
  const hasInvalidSelection =
    validSlugs.length > 0 && selectedJurisdictions.length !== validSlugs.length;

  return (
    <>
      {/* Canonical full-bleed page hero (shared PageHero shell). */}
      <PageHero
        eyebrow="Compare"
        titleId="compare-hero-title"
        title={
          countryLabels.length === 0
            ? "Compare countries, side by side."
            : countryLabels.join(" vs. ")
        }
        description={
          <>
            Overview, source-native governance evidence, chambers, elections,
            and international memberships &mdash; any two or three countries in
            one view.
          </>
        }
        engraving={pageHeroArt("compare")}
      />

      <EditorialPage width="full">
        <section className="picker-row" aria-label="Country selection">
          <Suspense fallback={null}>
            <CompareCountrySelector selectedCards={selectedCards} />
          </Suspense>
        </section>

        {countriesResult.status === "unavailable" ? (
          <Banner variant="warn">
            The country catalog is temporarily unavailable. This does not mean
            that Civica has no country records.
          </Banner>
        ) : null}

        {hasInvalidSelection && countriesResult.status === "available" ? (
          <Banner variant="warn">
            One or more requested country records are no longer available for
            comparison. Choose two listed countries to continue.
          </Banner>
        ) : null}

        {validSlugs.length === 0 && (
          <div className="compare-empty">
            <p className="compare-empty-title">
              Choose two or three countries above to begin comparing.
            </p>
            <p className="compare-empty-sub">
              You&apos;ll see an overview, source-native governance evidence,
              parliamentary chambers side-by-side, recent elections, and
              international memberships.
            </p>
          </div>
        )}

        {validSlugs.length === 1 && (
          <div className="compare-empty">
            <p className="compare-empty-title">
              Pick one more country to start the comparison.
            </p>
          </div>
        )}

        {comparison ? (
          <ComparisonSections
            countries={selectedJurisdictions}
            comparison={comparison}
          />
        ) : null}
      </EditorialPage>
    </>
  );
}

function ComparisonSections({
  countries: selectedJurisdictions,
  comparison,
}: {
  countries: readonly ComparedCountry[];
  comparison: Comparison;
}) {
  const unavailableSections = UNAVAILABLE_LABELS.flatMap(([key, label]) =>
    comparison[key].status === "unavailable" ? [label] : [],
  );
  const facts = atlasSurfaceQueryValue(comparison.facts) ?? {};
  const governmentStructures = atlasSurfaceQueryValue(
    comparison.governmentStructures,
  );
  const chambers = atlasSurfaceQueryValue(comparison.chambers);
  const elections = atlasSurfaceQueryValue(comparison.elections);
  const histories = atlasSurfaceQueryValue(comparison.indicatorHistories);
  const governanceEvidence =
    atlasSurfaceQueryValue(comparison.governanceEvidence) ?? [];
  const sources = atlasSurfaceQueryValue(comparison.sources);
  const sourceFreshness = sources
    ? Object.fromEntries(
        sources.map((source) => [
          source.id,
          source.lastSyncAt?.toISOString() ?? null,
        ]),
      )
    : null;
  const downloadableSourceIds = SOURCE_RIGHTS.filter(
    (rights) => rights.publicExport === "allowed",
  ).map((rights) => rights.sourceId);

  // One entry per compared country, in column order.
  const columns = selectedJurisdictions.map((jurisdiction, index) => ({
    jurisdiction,
    identity: {
      id: jurisdiction.id,
      slug: jurisdiction.slug,
      name: jurisdiction.name,
      iso2: jurisdiction.iso2,
      iso3: jurisdiction.iso3,
    },
    seriesColor: SERIES_VARS[index] ?? SERIES_VARS[0],
    index,
  }));
  const identityColumns = columns.map(({ identity, seriesColor }) => ({
    jurisdiction: identity,
    seriesColor,
  }));

  return (
    <>
      <CompareSectionNav
        countryLabels={selectedJurisdictions.map((country) => country.name)}
      />

      {unavailableSections.length > 0 ? (
        <Banner variant="warn">
          Some comparison data is temporarily unavailable: {unavailableSections.join(", ")}. This does not mean the selected countries have no records in those sections.
        </Banner>
      ) : null}

      <section id="overview" className="compare-section">
        <div className="compare-section-eyebrow">I · OVERVIEW</div>
        <h2 className="compare-section-heading">
          The shape of each country.
        </h2>
        <CompareOverview
          countries={columns.map(({ jurisdiction, seriesColor, index }) => ({
            jurisdiction,
            govStructure: governmentStructures?.[index] ?? {
              bodies: [],
              offices: [],
              currentTerms: [],
            },
            seriesColor,
            facts: facts[jurisdiction.id] ?? {},
          }))}
        />
      </section>

      <section id="governance-evidence" className="compare-section">
        <div className="compare-section-eyebrow">
          II · GOVERNANCE EVIDENCE
        </div>
        <h2 className="compare-section-heading">
          What established sources report.
        </h2>
        <Banner variant="info">
          Each source keeps its native scale. Civica does not average the
          rows or turn them into a country-quality ranking.
        </Banner>
        {governanceEvidence.length === 0 ? (
          <div className="editorial-empty">
            No source-native governance observations are currently
            compiled for the selected countries. This is a coverage gap,
            not a country-quality finding.
          </div>
        ) : governanceEvidence.flatMap((evidence) =>
          evidence
            ? [
                <div
                  key={evidence.country.slug}
                  className="editorial-section"
                >
                  <h3>{evidence.country.name}</h3>
                  <GovernanceEvidenceTable
                    countryName={evidence.country.name}
                    rows={evidence.rows}
                  />
                </div>,
              ]
            : [],
        )}
      </section>

      <section id="longitudinal" className="compare-section">
        <div className="compare-section-eyebrow">
          III · LONGITUDINAL INDICATORS
        </div>
        <h2 className="compare-section-heading">
          How the same published measure changes over time.
        </h2>
        <Banner variant="info">
          Choose one source-native indicator, then toggle countries or the
          time range. The chart uses one visual 0–100 axis while hover and
          downloads retain the publisher&apos;s original units.
        </Banner>
        {comparison.indicatorHistories.status === "unavailable" ? (
          <Banner variant="warn">
            Longitudinal comparison is temporarily unavailable. A data
            outage does not mean that the selected countries have no
            history.
          </Banner>
        ) : (
          <CompareIndicatorHistory
            countries={columns.map(({ jurisdiction, seriesColor, index }) => ({
              slug: jurisdiction.slug,
              name: jurisdiction.name,
              colorVar: seriesColor,
              series: histories?.[index] ?? [],
            }))}
            downloadableSourceIds={downloadableSourceIds}
            sourceFreshness={sourceFreshness}
          />
        )}
      </section>

      <section id="conditions" className="compare-section">
        <div className="compare-section-eyebrow">IV · CONDITIONS</div>
        <h2 className="compare-section-heading">
          Material indicators, without a hidden composite.
        </h2>
        <CompareConditions
          countries={identityColumns}
          release={atlasSurfaceQueryValue(comparison.conditions)}
          releaseUnavailable={comparison.conditions.status === "unavailable"}
        />
      </section>

      <section id="chambers" className="compare-section">
        <div className="compare-section-eyebrow">V · CHAMBERS</div>
        <h2 className="compare-section-heading">
          Who sits in the legislature?
        </h2>
        <CompareChambers
          countries={columns.map(({ identity, seriesColor, index }) => ({
            jurisdiction: identity,
            chambers: chambers?.[index] ?? [],
            seriesColor,
          }))}
        />
      </section>

      <section id="elections" className="compare-section">
        <div className="compare-section-eyebrow">VI · ELECTIONS</div>
        <h2 className="compare-section-heading">
          When and how they vote.
        </h2>
        <CompareElections
          countries={columns.map(({ identity, seriesColor, index }) => ({
            jurisdiction: identity,
            electionAvailability: elections
              ? { status: "available", rows: elections[index] }
              : { status: "temporarily_unavailable" },
            seriesColor,
          }))}
        />
      </section>

      <section id="international" className="compare-section">
        <div className="compare-section-eyebrow">VII · INTERNATIONAL</div>
        <h2 className="compare-section-heading">
          How they show up in the world.
        </h2>
        <CompareInternational
          countries={identityColumns}
          memberships={atlasSurfaceQueryValue(comparison.memberships) ?? []}
        />
      </section>

      <footer className="compare-page-footer">
        {selectedJurisdictions.map((c) => (
          <Link key={c.slug} href={`/country/${c.slug}`}>
            {c.name} profile →
          </Link>
        ))}
        <Link href="/governance-evidence">Governance Evidence →</Link>
        <span className="compare-footer-meta">
          Source-native observations · no Civica country-quality composite
        </span>
      </footer>
    </>
  );
}
