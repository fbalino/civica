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
  title: "Cross-national Election Records — Calendar & Results",
  description:
    "An audited multi-source collection of national election records: legislative contests from IPU Parline, uneven presidential records from Wikidata, turnout from International IDEA, and separately labelled term-length projections.",
  alternates: { canonical: "https://civicaatlas.org/elections" },
  openGraph: withOg({
    title: "Cross-national Election Records — Calendar & Results · Civica Atlas",
    description:
      "An audited multi-source collection of legislative contests, uneven presidential records, turnout, and separately labelled term-length projections.",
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
      <h2>How votes become seats</h2>
      <p>The same ballots can give a party four seats or ten, depending on the rule that counts them.</p>
      <Button href="/elections/systems" variant="secondary" arrow>
        Compare electoral systems
      </Button>
    </section>
  );
}
