import type { Metadata } from "next";
import Link from "next/link";

import { CompareChambers } from "@/components/compare/CompareChambers";
import { CompareConditions } from "@/components/compare/CompareConditions";
import { CompareElections } from "@/components/compare/CompareElections";
import { CompareEvidence } from "@/components/compare/CompareEvidence";
import { CompareIndicatorHistory } from "@/components/compare/CompareIndicatorHistory";
import { CompareInternational } from "@/components/compare/CompareInternational";
import { CompareGovernment, CompareOverview } from "@/components/compare/CompareOverview";
import { CountryFlag } from "@/components/CountryFlag";
import { Disclosure } from "@/components/editorial/Disclosure";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { PageSection } from "@/components/editorial/PageSection";
import { GovernanceEvidenceTable } from "@/components/governance-evidence/GovernanceEvidenceTable";
import { PageHeader } from "@/components/PageHeader";
import { SectionNav } from "@/components/SectionNav";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";
import { comparedPlace, comparePath, formsSentence, partnersFor, SUGGESTED_COMPARISONS } from "@/lib/compare/compared";
import {
  COMPARE_MAX_COUNTRIES,
  COMPARE_MIN_COUNTRIES,
  getComparedCountries,
  loadComparison,
  type Comparison,
  type ComparedCountry,
} from "@/lib/compare/load-comparison";
import { parseCountrySlugs } from "@/lib/constitution/slugs";
import { withOg } from "@/lib/og";
import { SOURCE_RIGHTS } from "@/lib/rights/manifest";
import { governmentInWords } from "@/lib/text/clean";
import { CompareCountrySelector } from "./CompareCountrySelector";
import "@/components/factbook/legislature.css";
import "@/app/styles/routes/compare.css";

// Request-live: the compared countries are an open-ended query.
const SECTIONS = [
  { id: "overview", label: "At a glance" },
  { id: "government", label: "Government" },
  { id: "chambers", label: "Legislature" },
  { id: "elections", label: "Elections" },
  { id: "governance-evidence", label: "Evidence" },
  { id: "longitudinal", label: "History" },
  { id: "conditions", label: "Conditions" },
  { id: "international", label: "Organizations" },
];

export const revalidate = 0;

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
      "Compare any two or three countries side by side: size and people, government, parliamentary chambers, elections, published governance evidence, and international memberships.",
    alternates: { canonical },
    openGraph: withOg({
      title: `${title} · Civica Atlas`,
      description:
        "Compare government, chambers, elections, published evidence, and memberships for any two or three countries.",
      url: canonical,
    }),
  };
}

const UNAVAILABLE_LABELS: Array<[keyof Comparison, string]> = [
  ["governanceEvidence", "governance evidence"],
  ["governmentStructures", "government"],
  ["chambers", "chambers"],
  ["memberships", "international memberships"],
  ["indicatorHistories", "longitudinal indicators"],
  ["conditions", "Conditions"],
  ["sources", "source freshness"],
  ["facts", "reconciled figures"],
];

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const requested = parseCountrySlugs(sp?.c, COMPARE_MAX_COUNTRIES);
  const countriesResult = await captureAtlasSurfaceQuery(() =>
    getComparedCountries(requested),
  );
  const countries = atlasSurfaceQueryValue(countriesResult) ?? [];
  // The sections exist only once two countries are chosen.
  const comparison =
    countries.length >= COMPARE_MIN_COUNTRIES
      ? await loadComparison(countries)
      : null;
  const forms = formsSentence(
    countries.map(({ name, governmentType, governmentTypeDetail }) => ({
      name,
      form: governmentInWords(governmentTypeDetail ?? governmentType),
    })),
  );

  return (
    <>
      <PageHeader
        titleId="compare-hero-title"
        title={
          countries.length === 0
            ? "Compare countries, side by side"
            : countries.length === 1
              ? `Compare ${countries[0].name}`
              : countries.map(({ name }) => name).join(" vs. ")
        }
        description={
          comparison && forms
            ? forms
            : "Two or three countries in the same rows, on the same scales: size and people, government, legislatures, elections, published evidence, and memberships."
        }
      />

      <div className="page compare-page">
        <section aria-label="Countries compared">
          <CompareCountrySelector
            selected={countries.map(({ slug, name, iso2, jurisdictionStatus }) => ({ slug, name, iso2, status: jurisdictionStatus }))}
          />
        </section>

        {countriesResult.status === "unavailable" ? (
          <Notice tone="warning">
            The country catalog is temporarily unavailable. This does not mean
            that Civica has no country records.
          </Notice>
        ) : countries.length !== requested.length ? (
          <Notice tone="warning">
            One or more requested country records are no longer available for
            comparison. Choose two listed countries to continue.
          </Notice>
        ) : null}

        {comparison || countriesResult.status === "unavailable" ? null : (
          <Suggestions chosen={countries[0]} />
        )}
      </div>

      {comparison ? (
        <ComparisonSections countries={countries} comparison={comparison} />
      ) : null}
    </>
  );
}

/** Where to begin: whole comparisons for a reader without a country, partners for one with a first. */
async function Suggestions({ chosen }: { chosen?: ComparedCountry }) {
  const pairs = chosen
    ? partnersFor(chosen.slug).map((slug) => ({ slugs: [chosen.slug, slug], why: null }))
    : SUGGESTED_COMPARISONS;
  const known = await captureAtlasSurfaceQuery(() =>
    getComparedCountries([...new Set(pairs.flatMap(({ slugs }) => slugs))]),
  );
  const bySlug = new Map(
    (atlasSurfaceQueryValue(known) ?? []).map((country) => [country.slug, country]),
  );
  const ready = pairs.flatMap(({ slugs, why }) => {
    const own = slugs.flatMap((slug) => bySlug.get(slug) ?? []);
    return own.length === slugs.length ? [{ slugs, why, own }] : [];
  });
  if (ready.length === 0) return null;
  return (
    <section className="compare-suggestions" aria-labelledby="compare-suggestions-title">
      <h2 id="compare-suggestions-title">
        {chosen ? "Choose a second country, or one of these" : "Or begin with one of these"}
      </h2>
      <ul>
        {ready.map(({ slugs, why, own }) => {
          const named = chosen ? own.slice(1) : own;
          return (
            <li key={slugs.join(" ")}>
              <Link href={comparePath(slugs)}>
                <span className="compare-suggestions__flags">
                  {named.map(({ slug, iso2 }) => (
                    <CountryFlag key={slug} iso2={iso2} size={28} decorative />
                  ))}
                </span>
                <span className="compare-suggestions__names">
                  {named.map(({ name }) => name).join(", ")}
                </span>
                {why ? <span className="compare-suggestions__why">{why}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ComparisonSections({
  countries,
  comparison,
}: {
  countries: readonly ComparedCountry[];
  comparison: Comparison;
}) {
  const places = countries.map(comparedPlace);
  const unavailableSections = UNAVAILABLE_LABELS.flatMap(([key, label]) =>
    comparison[key].status === "unavailable" ? [label] : [],
  );
  const facts = atlasSurfaceQueryValue(comparison.facts) ?? {};
  const governments = atlasSurfaceQueryValue(comparison.governmentStructures);
  const chambers = atlasSurfaceQueryValue(comparison.chambers);
  const elections = atlasSurfaceQueryValue(comparison.elections);
  const histories = atlasSurfaceQueryValue(comparison.indicatorHistories);
  const evidence = atlasSurfaceQueryValue(comparison.governanceEvidence) ?? [];
  const sources = atlasSurfaceQueryValue(comparison.sources);
  const readAt = sources
    ? Object.fromEntries(sources.map(({ id, lastSyncAt }) => [id, lastSyncAt?.toISOString() ?? null]))
    : null;

  return (
    <>
      <SectionNav label="Compare sections" items={SECTIONS} />
      <div className="page compare-page">
        {unavailableSections.length > 0 ? (
          <Notice tone="warning">
            Some comparison data is temporarily unavailable:{" "}
            {unavailableSections.join(", ")}.
            This does not mean the selected countries have no records in those
            sections.
          </Notice>
        ) : null}

        <PageSection id="overview" title="At a glance">
          <CompareOverview
            countries={countries.map((jurisdiction, index) => ({
              place: places[index],
              jurisdiction,
              facts: facts[jurisdiction.id] ?? {},
            }))}
          />
        </PageSection>

        <PageSection id="government" title="Government">
          <CompareGovernment
            wikidataReadAt={readAt?.wikidata ?? null}
            countries={countries.map((jurisdiction, index) => ({
              place: places[index],
              jurisdiction,
              government: governments?.[index] ?? { bodies: [], offices: [], currentTerms: [] },
            }))}
          />
        </PageSection>

        <PageSection id="chambers" title="Legislature">
          <CompareChambers
            countries={places.map((place, index) => ({ place, chambers: chambers?.[index] ?? [] }))}
          />
        </PageSection>

        <PageSection id="elections" title="Elections">
          <CompareElections
            countries={places.map((place, index) => ({
              place,
              electionAvailability: elections
                ? { status: "available", rows: elections[index] }
                : { status: "temporarily_unavailable" },
            }))}
          />
        </PageSection>

        <PageSection id="governance-evidence" title="Evidence">
          {evidence.some((entry) => entry) ? (
            <CompareEvidence countries={places} evidence={evidence}>
              {evidence.flatMap((entry) =>
                entry
                  ? [
                      <Disclosure key={entry.country.slug} summary={`${entry.country.name}: every figure, its edition, and its terms`}>
                        <GovernanceEvidenceTable countryName={entry.country.name} rows={entry.rows} />
                      </Disclosure>,
                    ]
                  : [],
              )}
            </CompareEvidence>
          ) : (
            <EmptyState title="No published governance figures are held for the selected countries.">
              <p>This is a coverage gap, not a country-quality finding.</p>
            </EmptyState>
          )}
        </PageSection>

        <PageSection id="longitudinal" title="History">
          {histories ? (
            <CompareIndicatorHistory
              countries={places.map((place, index) => ({ place, series: histories[index] }))}
              downloadableSourceIds={SOURCE_RIGHTS.filter(({ publicExport }) => publicExport === "allowed").map(({ sourceId }) => sourceId)}
              sourceFreshness={readAt}
            />
          ) : (
            <Notice tone="warning">
              Longitudinal comparison is temporarily unavailable. A data outage
              does not mean that the selected countries have no history.
            </Notice>
          )}
        </PageSection>

        <PageSection id="conditions" title="Conditions">
          <CompareConditions
            countries={places}
            release={atlasSurfaceQueryValue(comparison.conditions)}
            releaseUnavailable={comparison.conditions.status === "unavailable"}
          />
        </PageSection>

        <PageSection
          id="international"
          title="Organizations"
          lead={
            <p>
              Not recorded means that the list Civica holds is not complete, so
              the country may still be a member.
            </p>
          }
        >
          <CompareInternational
            countries={places}
            memberships={atlasSurfaceQueryValue(comparison.memberships) ?? []}
          />
        </PageSection>

        <nav className="editorial-footer-nav" aria-label="Where to go next">
          {places.map(({ slug, name }) => (
            <Link key={slug} href={`/country/${slug}`}>
              {name}
            </Link>
          ))}
          <Link href="/governance-evidence">Governance evidence for every country</Link>
          <Link href="/rankings">Every country, one measure at a time</Link>
        </nav>
      </div>
    </>
  );
}
