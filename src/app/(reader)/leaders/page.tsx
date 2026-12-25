import type { Metadata } from "next";
import Link from "next/link";

import leaderRelease from "../../../../data/leaders-directory-release.v1.json";
import { Banner } from "@/components/editorial/Banner";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { WorldLeadersDirectoryClient } from "@/components/leaders/WorldLeadersDirectoryClient";
import {
  getWorldLeadersDirectory,
} from "@/lib/leaders/query";
import {
  leaderDirectoryCountSummary,
  type LeaderDirectoryRow,
} from "@/lib/leaders/directory";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";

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

  return (
    <EditorialPage
      width="full"
      breadcrumbs={
        <ol className="editorial-breadcrumbs-list">
          <li><Link href="/">Home</Link></li>
          <li aria-current="page">World leaders</li>
        </ol>
      }
      title="World leaders"
      meta={
        publicationReady && available
          ? `${counts.people.toLocaleString("en")} people · ${counts.jurisdictions.toLocaleString("en")} countries and areas · live verified records`
          : "Current-officeholder verification in progress"
      }
    >
      <section className="editorial-section">
        <SectionHeader
          eyebrow="Atlas directory"
          title="Current principal officeholders"
          dek="Search and sort source-backed heads of state and heads of government. Missing portraits, dates, or records remain missing; they never imply that a country lacks a leader."
        />
        {!publicationReady ? (
          <Banner variant="warn">
            Publication is paused while Civica refreshes the retained
            officeholder source and resolves stale or ambiguous current-term
            records. The directory does not publish the older roster as
            current.
          </Banner>
        ) : !available ? (
          <Banner variant="warn">
            Leadership records are temporarily unavailable. Civica is not
            treating this outage as an empty world-leaders directory.
          </Banner>
        ) : rows.length === 0 ? (
          <Banner variant="info">
            No source-verified current principal-office records are available.
          </Banner>
        ) : (
          <WorldLeadersDirectoryClient rows={rows} />
        )}
        <Banner variant="info">
          <strong>About this directory.</strong> Acting, interim, and caretaker
          labels appear only when the source&apos;s office title says so. Two
          people in the same role are marked as co-leadership; one person in
          both roles is marked as dual office. When the source names several
          current holders that contradict each other, the role is left out.
          Each record shows the date Civica retrieved it from Wikidata.
        </Banner>
      </section>
    </EditorialPage>
  );
}
