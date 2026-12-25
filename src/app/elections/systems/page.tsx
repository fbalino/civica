import type { Metadata } from "next";
import { getElectoralSystemBuckets } from "@/lib/elections/electoral-systems";
import { getSource } from "@/lib/db/queries-sources";
import { withOg } from "@/lib/og";
import { PageHeader } from "@/components/PageHeader";
import type { SystemKey, SystemCountry } from "@/lib/elections/electoral-systems";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { SectionNav } from "@/components/SectionNav";
import { SourceDot } from "@/components/SourceDot";
import { ElectoralSystemComparison, type ElectoralRule } from "@/components/charts/power";
import { WorldMap } from "@/components/charts/world";
import { Notice } from "@/components/editorial/Notice";
import { MAP_COUNTRIES } from "@/lib/jurisdictions/map-countries";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { CHART_CATEGORICAL } from "@/lib/charts";
import { SystemSection } from "./SystemSection";
import { SYSTEMS } from "./systems";
import "@/app/styles/routes/politics.css";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "How Electoral Systems Work — FPTP, PR, Mixed & More",
  description:
    "How the legislatures classified in IPU Parline turn votes into seats: First Past the Post, proportional representation, mixed-member, ranked choice, and two-round systems.",
  alternates: { canonical: "https://civicaatlas.org/elections/systems" },
  openGraph: withOg({
    title: "How Electoral Systems Work — FPTP, PR, Mixed & More · Civica Atlas",
    description:
      "First Past the Post, proportional representation, mixed-member, ranked choice, and two-round systems, with per-country data from IPU Parline.",
    url: "https://civicaatlas.org/elections/systems",
  }),
};

export default async function ElectoralSystemsPage() {
  let buckets: Record<SystemKey, SystemCountry[]> = {
    fptp: [],
    pr: [],
    mixed: [],
    ranked: [],
    trs: [],
    other: [],
  };
  let sourceRetrievedAt: string | null = null;
  let dataAvailable = false;

  try {
    buckets = await getElectoralSystemBuckets();
    dataAvailable = true;
  } catch (err) {
    // A failed read aborts the cached render (PLT-033).
    rethrowDatabaseFailure(err);
    console.error("[elections/systems] classification query failed:", err);
  }

  if (dataAvailable) {
    try {
      const source = await getSource("ipu_parline");
      sourceRetrievedAt = source?.lastSyncAt
        ? source.lastSyncAt.toISOString()
        : null;
    } catch (err) {
      rethrowDatabaseFailure(err);
      console.error("[elections/systems] source freshness query failed:", err);
    }
  }

  return (
    <>
      <PageHeader
        titleId="elsys-hero-title"
        title="How electoral systems work"
        breadcrumbs={[{ label: "Elections", href: "/elections" }, { label: "Electoral systems" }]}
        description={
          <>
            An electoral system is the rule that turns votes into seats. Six families of rules cover the legislatures IPU Parline
            describes. The rule shapes a result; parties, districts, and voters do the rest.
          </>
        }
      />
      <SectionNav
        items={[
          { id: "compared", label: "Same ballots" },
          ...(dataAvailable ? [{ id: "world", label: "World map" }] : []),
          ...SYSTEMS.map(({ key, tab }) => ({ id: key, label: tab })),
        ]}
      />
      <div className="page politics">
        <section id="compared" className="politics-section politics-section--figure">
          <ElectoralSystemComparison headingLevel={2} lead arrival="on-load" hrefFor={(rule) => `#${familyOf(rule)}`} />
        </section>
        {dataAvailable ? (
          <section id="world" className="politics-section politics-section--figure">
            <SystemsMap buckets={buckets} retrievedAt={sourceRetrievedAt} />
          </section>
        ) : (
          <Notice tone="warning">
            <p>The list of countries under each system is temporarily unavailable. The explanations below do not depend on it.</p>
          </Notice>
        )}
        {SYSTEMS.map((system) => (
          <SystemSection key={system.key} system={system} countries={dataAvailable ? buckets[system.key] : null} retrievedAt={sourceRetrievedAt} />
        ))}
        <section className="politics-section">
          <h2 className="politics-small-title">Where this comes from</h2>
          <div className="prose-measure">
            <p>
              Civica groups the available records from{" "}
              <a href="https://api.data.ipu.org/v1/documentation/">IPU Parline</a> (CC BY-NC-SA 4.0), which names a family and a kind of
              system for each chamber. The lower or only chamber speaks for its country. The alternative vote and the single transferable
              vote stand together here because their ballots look alike; IPU files them apart. Every other group is IPU&rsquo;s own. The
              review of IPU&rsquo;s reuse terms is pending, so these rows are not in the public downloads.
            </p>
            <p>
              The explanations follow the <a href="https://aceproject.org/ace-en/topics/es">ACE Electoral Knowledge Network</a> and
              International IDEA&rsquo;s{" "}
              <a href="https://www.idea.int/publications/catalogue/electoral-system-design-new-international-idea-handbook">
                handbook on electoral system design
              </a>
              . They describe how rules work and what often goes with them, not what a rule will do in any one country. The ballots in the
              diagrams are invented.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}

const familyOf = (rule: ElectoralRule): SystemKey => SYSTEMS.find(({ rules }) => rules.includes(rule))!.key;

const codeOf = new Map(directory.rows.map(({ slug, iso3 }) => [slug, iso3]));

/**
 * The first six slots, because any two of them may touch on a map and stay apart
 * for colour-blind readers. The three commonest families take the ones the
 * parties of the diagrams leave free.
 */
const FAMILY_COLORS = [3, 4, 5, 0, 1, 2].map((slot) => CHART_CATEGORICAL[slot]);

/** Which family elects the lower or only chamber of each country. */
function SystemsMap({ buckets, retrievedAt }: { buckets: Record<SystemKey, SystemCountry[]>; retrievedAt: string | null }) {
  const values = Object.fromEntries(
    SYSTEMS.flatMap(({ key }) => buckets[key].flatMap(({ slug }) => (codeOf.get(slug) ? [[codeOf.get(slug)!, key]] : []))),
  );
  const largest = [...SYSTEMS].sort((a, b) => buckets[b.key].length - buckets[a.key].length)[0];
  const total = SYSTEMS.reduce((sum, { key }) => sum + buckets[key].length, 0);
  return (
    <WorldMap
      headingLevel={2}
      lead
      title={`${buckets[largest.key].length} of ${total} legislatures are elected by ${largest.name[0].toLowerCase()}${largest.name.slice(1)}`}
      description="The system that elects each country’s lower or only chamber. Select a system to see it alone, or a country to read it."
      countries={MAP_COUNTRIES.filter(({ iso3, uncounted }) => !uncounted || values[iso3])}
      scopeLabel="Sovereign states"
      focus={largest.key}
      layers={[
        {
          id: "electoral-system",
          label: "Electoral system, IPU Parline",
          subject: "Electoral system",
          classes: SYSTEMS.map(({ key, tab }, i) => ({ key, label: tab, color: FAMILY_COLORS[i] })),
          values,
          missingLabel: "Not classified",
          source: (
            <>
              Source: <a href="https://data.ipu.org/">IPU Parline</a>, CC BY-NC-SA 4.0. <SourceDot source="ipu_parline" retrievedAt={retrievedAt} /> Civica
              grouped its records into these six.
            </>
          ),
        },
      ]}
    />
  );
}
