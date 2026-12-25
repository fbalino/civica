import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { IntentLink } from "@/components/IntentLink";
import { CompareChambers } from "@/components/compare/CompareChambers";
import { CompareConditions } from "@/components/compare/CompareConditions";
import { CompareElections } from "@/components/compare/CompareElections";
import { CompareEvidence } from "@/components/compare/CompareEvidence";
import { CompareIndicatorHistory } from "@/components/compare/CompareIndicatorHistory";
import { CompareInternational } from "@/components/compare/CompareInternational";
import { CompareGovernment, CompareOverview } from "@/components/compare/CompareOverview";
import { CountryFlag } from "@/components/CountryFlag";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Notice } from "@/components/editorial/Notice";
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
import { comparedSeries } from "@/lib/compare/history";
import { parseCountrySlugs } from "@/lib/constitution/slugs";
import { joinWords } from "@/lib/charts/words";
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

/** More than a comparison holds, so that the page can say which it left out. */
const MOST_ADDRESSES = 8;

/** Which of the requested places are not in the comparison, and why. */
function leftOut(requested: readonly string[], found: readonly ComparedCountry[]): string[] {
  const unknown = requested.filter((slug) => found.every((country) => country.slug !== slug)).map((slug) => `“${slug.slice(0, 60)}”`);
  const extra = found.slice(COMPARE_MAX_COUNTRIES).map(({ name }) => name);
  return [
    ...(unknown.length > 0 ? [`Civica has no country at the ${unknown.length === 1 ? "address" : "addresses"} ${joinWords(unknown)}.`] : []),
    ...(extra.length > 0 ? [`A comparison holds up to three countries, so ${joinWords(extra)} ${extra.length === 1 ? "is" : "are"} left out.`] : []),
  ];
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const requested = parseCountrySlugs(sp?.c, MOST_ADDRESSES);
  let slugs = requested.slice(0, COMPARE_MAX_COUNTRIES);

  // Default (no selection) uses the canonical page-type template. When two or
  // three countries are selected, front-load their names.
  let title = "Compare Countries — Government, Economy & Governance";
  try {
    if (requested.length > 0) {
      const countries = (await getComparedCountries(requested)).slice(0, COMPARE_MAX_COUNTRIES);
      slugs = countries.map(({ slug }) => slug);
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
  ["elections", "elections"],
  ["memberships", "international memberships"],
  ["indicatorHistories", "figures over time"],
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
  const requested = parseCountrySlugs(sp?.c, MOST_ADDRESSES);
  const countriesResult = await captureAtlasSurfaceQuery(() =>
    getComparedCountries(requested),
  );
  const found = atlasSurfaceQueryValue(countriesResult) ?? [];
  const countries = found.slice(0, COMPARE_MAX_COUNTRIES);
  const omitted = countriesResult.status === "available" ? leftOut(requested, found) : [];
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
        ) : omitted.length > 0 ? (
          <Notice tone="warning">{omitted.join(" ")}</Notice>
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

/** A section whose data did not load. It never reads as a country without records. */
function Outage({ children }: { children: ReactNode }) {
  return (
    <Notice tone="warning" title="Temporarily unavailable">
      <p>{children}</p>
    </Notice>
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
  const facts = atlasSurfaceQueryValue(comparison.facts);
  const governments = atlasSurfaceQueryValue(comparison.governmentStructures);
  const chambers = atlasSurfaceQueryValue(comparison.chambers);
  const elections = atlasSurfaceQueryValue(comparison.elections);
  const histories = atlasSurfaceQueryValue(comparison.indicatorHistories);
  const evidence = atlasSurfaceQueryValue(comparison.governanceEvidence);
  const memberships = atlasSurfaceQueryValue(comparison.memberships);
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
              facts: facts ? (facts[jurisdiction.id] ?? {}) : null,
            }))}
          />
        </PageSection>

        <PageSection id="government" title="Government">
          <CompareGovernment
            wikidataReadAt={readAt?.wikidata ?? null}
            countries={countries.map((jurisdiction, index) => ({
              place: places[index],
              jurisdiction,
              government: governments?.[index] ?? null,
            }))}
          />
        </PageSection>

        <PageSection id="chambers" title="Legislature">
          {chambers ? (
            <CompareChambers countries={places.map((place, index) => ({ place, chambers: chambers[index] }))} />
          ) : (
            <Outage>The chambers of these countries cannot be read right now.</Outage>
          )}
        </PageSection>

        <PageSection id="elections" title="Elections">
          <CompareElections
            countries={places.map((place, index) => ({
              place,
              electionAvailability: elections
                ? { status: "available", ...elections[index] }
                : { status: "temporarily_unavailable" },
              chambers: chambers ? chambers[index].map(({ body }) => body) : null,
            }))}
          />
        </PageSection>

        <PageSection id="governance-evidence" title="Evidence">
          {evidence ? (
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
            <Outage>The publishers&rsquo; figures cannot be read right now.</Outage>
          )}
        </PageSection>

        <PageSection id="longitudinal" title="History">
          {histories ? (
            <CompareIndicatorHistory
              countries={places.map((place, index) => ({ place, series: comparedSeries(histories[index]) }))}
              downloadableSourceIds={SOURCE_RIGHTS.filter(({ publicExport }) => publicExport === "allowed").map(({ sourceId }) => sourceId)}
              sourceFreshness={readAt}
            />
          ) : (
            <Outage>The figures over time cannot be read right now.</Outage>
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
        >
          {memberships ? null : (
            <Outage>
              Some memberships cannot be read right now. The table shows the
              lists that Civica checked by hand.
            </Outage>
          )}
          <CompareInternational countries={places} memberships={memberships ?? []} />
        </PageSection>

        <nav className="editorial-footer-nav" aria-label="Where to go next">
          {places.map(({ slug, name }) => (
            <IntentLink key={slug} href={`/country/${slug}`}>
              {name}
            </IntentLink>
          ))}
          <Link href="/governance-evidence">Governance evidence for every country</Link>
          <Link href="/rankings">Every country, one measure at a time</Link>
        </nav>
      </div>
    </>
  );
}
