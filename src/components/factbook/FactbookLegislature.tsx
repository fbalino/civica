import { Fragment, type ReactNode } from "react";

import { SeatChart, type Chamber } from "@/components/charts/power";
import { readChamber } from "@/components/charts/power/chamber";
import { DefinitionRows, type DefinitionRow } from "@/components/editorial/DefinitionRows";
import { FigureSection } from "@/components/editorial/FigureSection";
import { Note, Notice } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import { joinWords } from "@/lib/charts";
import { chamberAnswer } from "@/lib/country/chamber-answer";
import { chambersOfLegislature } from "@/lib/country/chambers";
import { getLegislatureContext } from "@/lib/db/queries-legislature";
import { passedElectionNote } from "@/lib/elections/date-status";
import { getLegislatureForJurisdiction } from "@/lib/factbook/legislature";
import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { ChamberSource } from "./ChamberSource";

export interface FactbookLegislatureProps {
  jurisdictionId: string;
  countryName: string;
}

/**
 * Who holds the seats, and how they are filled. The seats are the publisher's
 * count for each chamber; a chamber whose party rows cannot be its present
 * membership is drawn without parties and says why. Every date and figure
 * about the election names the kind of record it is.
 */
export async function FactbookLegislature({
  jurisdictionId,
  countryName,
}: FactbookLegislatureProps) {
  const [dataResult, contextResult] = await Promise.allSettled([
    getLegislatureForJurisdiction(jurisdictionId),
    getLegislatureContext(jurisdictionId),
  ]);
  // A failed read aborts the cached render (PLT-033); the unavailable states
  // below render only without a configured database.
  if (dataResult.status === "rejected") rethrowDatabaseFailure(dataResult.reason);
  if (contextResult.status === "rejected") {
    rethrowDatabaseFailure(contextResult.reason);
  }
  const compositionUnavailable = dataResult.status === "rejected";
  const electionContextUnavailable = contextResult.status === "rejected";
  const data = dataResult.status === "fulfilled" ? dataResult.value : null;
  const context =
    contextResult.status === "fulfilled" ? contextResult.value : null;

  const chambers = data ? [data.lower, ...(data.upper ? [data.upper] : [])] : [];
  const drawn = chambersOfLegislature(data);
  const answer = chamberAnswer(drawn);
  const hasParties = drawn.some((chamber) => readChamber(chamber).held !== null);
  const governing = chambers.flatMap((chamber) =>
    chamber.parties.filter(({ id }) => chamber.governingPartyIds.includes(id)).map(({ name }) => name),
  );
  const facts = context?.keyFacts;
  const dot = (evidence: { sourceId: string; retrievedAt: string | null } | null | undefined) =>
    evidence ? <SourceDot source={evidence.sourceId} retrievedAt={evidence.retrievedAt} /> : null;
  const of = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ") || undefined;

  const rows: DefinitionRow[] = [];
  // Two chambers can be elected by different systems, so say which one.
  if (facts?.electoralSystem) {
    rows.push({ term: "Electoral system", value: <>{facts.electoralSystem} {dot(context?.systemEvidence)}</>, note: of(facts.electionChamber, facts.lastElectionYear && `as of ${facts.lastElectionYear}`) });
  }
  if (facts?.turnoutPercent != null) {
    rows.push({ term: "Turnout", value: <>{facts.turnoutPercent.toFixed(1)}% {dot(context?.turnoutEvidence)}</>, note: of(facts.electionChamber, facts.lastElectionYear) });
  }
  if (facts?.passedElectionDate) {
    rows.push({ term: "Election dated", value: formatPublicDate(facts.passedElectionDate, "long"), note: passedElectionNote(chambers.some((c) => c.parties.length > 0)) });
  }
  if (facts?.nextElectionYear) {
    const projected = facts.nextElectionBasis === "term_projection";
    rows.push({
      term: projected ? "Next election, estimated" : "Next election",
      value: <>{facts.nextElectionYear} {dot(context?.electionEvidence)}</>,
      note: projected
        ? "worked out from the length of the term"
        : facts.nextElectionStatus === "tentative"
          ? "tentative source date; schedule not independently verified"
          : "source-dated; schedule not independently verified",
    });
  } else if (facts?.lastElectionYear) {
    rows.push({ term: "Last election", value: <>{facts.lastElectionYear} {dot(context?.electionEvidence)}</>, note: facts.lastElectionName ?? undefined });
    rows.push({ term: "Next election", value: "Not on record", note: "no qualified source date or term-length projection" });
  }
  if (facts?.lastElectionResultsStatus) {
    rows.push({
      term: "Results by party",
      value: facts.lastElectionResultsStatus === "compiled" ? <a href="/elections">Compiled, under Elections</a> : "Not compiled",
      note: facts.lastElectionName ?? undefined,
    });
  }

  const states: ReactNode[] = [];
  if (compositionUnavailable) states.push(<Notice tone="warning">Chamber composition is temporarily unavailable.</Notice>);
  else if (!data) states.push(<Note>No chamber composition is available for {countryName}.</Note>);
  if (electionContextUnavailable) states.push(<Notice tone="warning">Qualified election context is temporarily unavailable.</Notice>);
  else if (!facts?.lastElectionYear) states.push(<Note>No qualified legislative election record is available for {countryName}.</Note>);

  return (
    <>
      {isDrawable(drawn) ? (
        <SeatChart
          beside
          title={answer ? answer.headline : `${formatPublicNumber(drawn.reduce((sum, { total }) => sum + total, 0))} seats in ${drawn.length === 1 ? "one chamber" : "two chambers"}`}
          description={
            <>
              {answer ? <p>{answer.detail}</p> : null}
              <p>One dot is one seat{drawn.length > 1 ? ", at the same size in both chambers" : ""}.{hasParties ? " A party without a recorded colour takes one of Civica\u2019s." : null}</p>
              {governing.length > 0 ? <p>Recorded as in government: {joinWords([...new Set(governing)])}.</p> : null}
            </>
          }
          chambers={drawn}
          source={
            <>
              {chambers.map((chamber) => (
                <ChamberSource key={chamber.id} chamber={chamber} named={chambers.length > 1} />
              ))}
            </>
          }
          notes={
            <p>
              Shares and the seats a majority needs are Civica&rsquo;s arithmetic. Seats the source gives to no party stay open. The rows are not
              offered as a download until the publisher&rsquo;s <a href="/licensing#rights-manifest">terms</a> are settled.
            </p>
          }
        />
      ) : null}
      {states.map((state, i) => <Fragment key={i}>{state}</Fragment>)}
      {rows.length > 0 ? (
        <FigureSection
          title="How the seats are filled"
          notes={<p>Election dates are calendar dates. No time of day or source timezone is recorded.</p>}
        >
          <DefinitionRows rows={rows} columns={2} />
        </FigureSection>
      ) : null}
    </>
  );
}

/** The chart takes one chamber or two. */
const isDrawable = (chambers: readonly Chamber[]): chambers is readonly [Chamber] | readonly [Chamber, Chamber] => chambers.length === 1 || chambers.length === 2;
