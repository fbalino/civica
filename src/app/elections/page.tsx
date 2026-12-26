import type { Metadata } from "next";
import { getAllChamberCompositions } from "@/lib/db/queries-chamber-composition";
import { getElectionOutlooks } from "@/lib/db/queries-election-outlook";
import { getQualifiedElections } from "@/lib/db/queries-elections";
import { getStoredSystems } from "@/lib/db/queries-government-bodies";
import ElectionsClient from "./ElectionsClient";
import { withOg } from "@/lib/og";
import { stripUndefined } from "@/lib/data/strip-undefined";
import { calendarDate } from "@/lib/elections/date-status";
import {
  buildElectionsPageModel,
  countriesWithCompiledResults,
  electionCoverage,
} from "@/lib/elections/page-model";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import { Button } from "@/components/editorial/Button";
import { AboutElections } from "./AboutElections";
import { TermsEnding, VoteCalendar } from "./NextVotes";
import "@/app/styles/routes/politics.css";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Elections by country: dates and results",
  description:
    "National elections by country: results, turnout and upcoming dates. Legislative results from IPU Parline; presidential records from Wikidata are less complete; some years are estimates.",
  alternates: { canonical: "https://civicaatlas.org/elections" },
  openGraph: withOg({
    title: "Elections by country: dates and results · Civica Atlas",
    description:
      "Each country’s election results, turnout and upcoming dates. Presidential records are less complete, and some years are estimates.",
    url: "https://civicaatlas.org/elections",
  }),
};

export default async function ElectionsPage() {
  const today = calendarDate(new Date());
  const elections = await readOrCredentialFreeFallback(
    async () => {
      const [rows, systems] = await Promise.all([getQualifiedElections(), getStoredSystems()]);
      const outlooks = await getElectionOutlooks({ rows, today });
      const compositions = await getAllChamberCompositions({ elections: rows, outlooks });
      const seated = new Set([...compositions].flatMap(([id, { status, sourceRow }]) => (status === "reported" && sourceRow?.sourceId ? [id] : [])));
      return stripUndefined(buildElectionsPageModel(rows, { outlooks: [...outlooks.values()], today, seated, systems }));
    },
    () => null,
  );

  return (
    <ElectionsClient
      elections={elections}
      countriesWithCompiledResults={countriesWithCompiledResults()}
      next={
        elections ? (
          <>
            <section id="next" className="politics-section politics-section--figure">
              <VoteCalendar model={elections} today={today} />
            </section>
            <TermsEnding model={elections} />
            <SystemsTeaser />
          </>
        ) : null
      }
      record={<AboutElections coverage={electionCoverage()} />}
    />
  );
}

/** The way to the page that explains how the seats below came about. */
function SystemsTeaser() {
  return (
    <section className="politics-aside">
      <h2>Electoral systems</h2>
      <p>The electoral system, the rule that turns votes into seats, decides how much of a legislature a given share of the vote wins.</p>
      <Button href="/elections/systems" variant="secondary" arrow>
        Compare electoral systems
      </Button>
    </section>
  );
}
