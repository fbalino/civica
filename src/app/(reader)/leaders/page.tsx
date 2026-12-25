import type { Metadata } from "next";

import leaderRelease from "../../../../data/leaders-directory-release.v1.json";
import { TenureOverview } from "@/components/charts/time";
import { PageHeader } from "@/components/PageHeader";
import { SourceDot } from "@/components/SourceDot";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { WorldLeadersDirectoryClient } from "@/components/leaders/WorldLeadersDirectoryClient";
import {
  getWorldLeadersDirectory,
} from "@/lib/leaders/query";
import {
  leaderDirectoryCountSummary,
  leaderDirectoryEntries,
  leadersOnce,
  recentHalf,
  type LeaderDirectoryRow,
} from "@/lib/leaders/directory";
import { stripUndefined } from "@/lib/data/strip-undefined";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { Notice, EmptyState } from "@/components/editorial/Notice";
import directory from "@/lib/jurisdictions/directory.generated.json";
import "@/app/styles/routes/politics.css";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "World Leaders Directory",
  description:
    "Verified current heads of state and heads of government, with sourced tenure dates and ambiguity disclosures.",
  alternates: { canonical: "https://civicaatlas.org/leaders" },
};

export default async function WorldLeadersDirectoryPage() {
  let rows: LeaderDirectoryRow[] = [];
  let available = false;
  const publicationReady = leaderRelease.publicationStatus === "ready";
  if (publicationReady) {
    try {
      rows = await getWorldLeadersDirectory();
      available = true;
    } catch (error) {
      // A failed read aborts the cached render (PLT-033). Without a configured
      // database the shell distinguishes an outage from a zero-row result.
      rethrowDatabaseFailure(error);
    }
  }
  const counts = leaderDirectoryCountSummary(rows);

  const entries = leaderDirectoryEntries(rows);
  const leaders = leadersOnce(entries);
  const starts = leaders.flatMap(({ since }) => since ?? []);
  const half = recentHalf(starts);
  const readOn = entries.map(({ sourceRetrievedAt }) => sourceRetrievedAt).sort().at(-1);

  return (
    <>
      <PageHeader
        title="World leaders"
        display
        description={
          publicationReady && available
            ? `The heads of state and heads of government on record for ${counts.jurisdictions.toLocaleString("en")} countries and areas: who they are, what they call the office, and since when.`
            : "Heads of state and heads of government: who they are, what they call the office, and since when."
        }
      />
      <div className="page politics">
        {!publicationReady ? (
          <Notice tone="warning">
            <p>
              This page is paused while Civica checks its records of who is in office. It does not show the older list as if it were current.
            </p>
          </Notice>
        ) : !available ? (
          <Notice tone="warning">
            <p>Leadership records are temporarily unavailable. This does not mean that no leader is on record.</p>
          </Notice>
        ) : entries.length === 0 || !readOn ? (
          <EmptyState title="No current leader is on record." />
        ) : (
          <>
            {half ? (
              <section className="politics-section politics-section--figure">
                <TenureOverview
                  headingLevel={2}
                  lead
                  arrival="on-load"
                  title={`${half.count} of the ${starts.length} leaders with a known start took office in ${half.year} or later`}
                  description="One dot for each leader, over the year they took office. Of those with a known start, the longest in office are named. Whoever holds two offices or leads several countries has one dot, from the earliest start."
                  source={
                    <>
                      Source: <a href="https://www.wikidata.org/">Wikidata</a>, CC0. <SourceDot source="wikidata" retrievedAt={readOn} />
                    </>
                  }
                  asOf={readOn.slice(0, 10)}
                  people={leaders.map(({ id, name, place, since }) => ({ id, name, place, start: since ?? null }))}
                />
              </section>
            ) : null}
            <section className="politics-section">
              <SectionHeader
                title="Leaders on record"
                dek={`Civica read these records from Wikidata on ${formatPublicDate(readOn, "long")}. A leader who left office since then, or whose entry there is out of date, can still be listed.`}
              />
              <WorldLeadersDirectoryClient entries={stripUndefined(entries.map((entry) => ({ ...entry, iso2: iso2Of.get(entry.jurisdictionSlug) ?? undefined })))} />
              <div className="politics-notes prose-measure">
                <p>
                  A leader of several countries has an entry for each. Names stand as Wikidata writes them in English, with the leader&rsquo;s own language beneath where it differs. A missing date or name stays missing; it never means that a country has no leader. Acting, interim, and caretaker appear only
                  where the source&rsquo;s own title says so. People who share one office are marked as co-leadership. Where the source names
                  several holders that contradict each other, the office is left out.
                </p>
              </div>
            </section>
          </>
        )}
      </div>
    </>
  );
}

const iso2Of = new Map(directory.rows.map(({ slug, iso2 }) => [slug, iso2]));
