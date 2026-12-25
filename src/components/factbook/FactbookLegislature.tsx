import { Fragment, type ReactNode } from "react";

import { SeatChart, type Chamber } from "@/components/charts/power";
import { readChamber } from "@/components/charts/power/chamber";
import { DefinitionRows, type DefinitionRow } from "@/components/editorial/DefinitionRows";
import { FigureSection } from "@/components/editorial/FigureSection";
import { Note, Notice } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import { joinWords } from "@/lib/charts";
import { whoControls } from "@/lib/country/chamber-answer";
import { chambersOfLegislature } from "@/lib/country/chambers";
import { monthOnly, remarkOn, votesInWords, votingDays, whenInWords, type ElectionLine } from "@/lib/country/elections";
import { getLegislatureContext } from "@/lib/db/queries-legislature";
import { passedElectionNote } from "@/lib/elections/date-status";
import { getLegislatureForJurisdiction } from "@/lib/factbook/legislature";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { inSentence } from "@/lib/text/place-in-sentence";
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
  // A council whose members are all appointed is won by nobody and elected by nobody.
  const appointed = drawn.length > 0 && drawn.every(({ noMajority }) => noMajority);
  const recorded = chambers.filter(({ parties, withheldReason }) => parties.length > 0 || withheldReason !== null);
  // The country page's own answer, on the same seats.
  const { answer, why } = whoControls(drawn);
  const hasParties = drawn.some((chamber) => readChamber(chamber).held !== null);
  const governing = chambers.filter(({ source }) => source !== null).flatMap((chamber) =>
    chamber.parties.filter(({ id }) => chamber.governingPartyIds.includes(id)).map(({ name }) => name),
  );
  const facts = context?.keyFacts;
  const dot = (evidence: { sourceId: string; retrievedAt: string | null } | null | undefined) =>
    evidence ? <SourceDot source={evidence.sourceId} retrievedAt={evidence.retrievedAt} /> : null;
  const of = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ") || undefined;

  const rows: DefinitionRow[] = [];
  if (appointed) rows.push({ term: "Members", value: "Appointed", note: "as the record of the seats groups them" });
  // Two chambers can be elected by different systems, so say which one.
  if (facts?.electoralSystem) {
    rows.push({ term: "Electoral system", value: <>{facts.electoralSystem} {dot(context?.systemEvidence)}</>, note: of(facts.electionChamber, facts.lastElectionYear && `as of ${facts.lastElectionYear}`) });
  }
  if (facts?.turnoutPercent != null) {
    rows.push({ term: "Turnout", value: <>{facts.turnoutPercent.toFixed(1)}% {dot(context?.turnoutEvidence)}</>, note: of(facts.electionChamber, facts.lastElectionYear) });
  }
  const dated = ([first]: readonly ElectionLine[]) => <>{whenInWords(first)} {dot(first.source ? { sourceId: first.source, retrievedAt: first.retrievedAt } : null)}</>;
  for (const day of votingDays(facts?.passedElections ?? [])) {
    rows.push({ term: "Election dated", value: dated(day), note: `${votesInWords(day)}. ${passedElectionNote(chambers.some((c) => c.parties.length > 0))}` });
  }
  if (facts && facts.nextElections.length > 0) {
    rows.push({ term: "Next election of the legislature", value: dated(facts.nextElections), note: [`${votesInWords(facts.nextElections)}, ${remarkOn(facts.nextElections[0])}`, monthOnly(facts.nextElections)].filter(Boolean).join("; ") });
  } else if (facts?.lastElectionYear && !appointed) {
    rows.push({ term: "Last election", value: <>{facts.lastElectionYear} {dot(context?.electionEvidence)}</>, note: facts.lastElectionName ?? undefined });
    rows.push({ term: "Next election of the legislature", value: "Not on record", note: facts.unsettled || (facts.passedElections.length > 0 ? "no later date and no estimate from the length of the term" : "no source date and no estimate from the length of the term") });
  }
  if (facts?.lastElectionResultsStatus && !appointed) {
    rows.push({
      term: "Results by party",
      value: facts.lastElectionResultsStatus === "compiled" ? <a href="/elections">Compiled, under Elections</a> : "Not compiled",
      note: facts.lastElectionName ?? undefined,
    });
  }

  const states: ReactNode[] = [];
  if (compositionUnavailable) states.push(<Notice tone="warning">Chamber composition is temporarily unavailable.</Notice>);
  else if (!data) states.push(<Note>No chamber composition is available for {inSentence(countryName)}.</Note>);
  if (electionContextUnavailable) states.push(<Notice tone="warning">Qualified election context is temporarily unavailable.</Notice>);
  else if (!facts?.lastElectionYear && !appointed) states.push(<Note>No qualified legislative election record is available for {inSentence(countryName)}.</Note>);

  return (
    <>
      {isDrawable(drawn) ? (
        <SeatChart
          beside
          title={answer ? answer.headline : `${formatPublicNumber(drawn.reduce((sum, { total }) => sum + total, 0))} seats in ${drawn.length === 1 ? "one chamber" : "two chambers"}`}
          description={
            <>
              {answer || why ? <p>{[answer?.detail, why].filter(Boolean).join(" ")}</p> : null}
              <p>One dot is one seat{drawn.length > 1 ? ", at the same size in both chambers" : ""}.{hasParties ? " A party without a recorded color takes one of Civica\u2019s." : null}</p>
              {governing.length > 0 ? <p>Recorded as in government: {joinWords([...new Set(governing)])}.</p> : null}
            </>
          }
          chambers={drawn}
          source={
            <>
              {recorded.length === 0 ? <p>No publisher is on record for its parties.</p> : null}
              {recorded.map((chamber) => (
                <ChamberSource key={chamber.id} chamber={chamber} named={chambers.length > 1} />
              ))}
            </>
          }
          notes={
            hasParties || appointed ? (
              <p>
                {appointed ? "Shares are" : "Shares and the seats a majority needs are"} Civica&rsquo;s arithmetic. Seats the source gives to no party stay open. The rows
                are not offered as a download until the publisher&rsquo;s <a href="/licensing#rights-manifest">terms</a> are settled.
              </p>
            ) : undefined
          }
        />
      ) : null}
      {states.map((state, i) => <Fragment key={i}>{state}</Fragment>)}
      {rows.length > 0 ? (
        <FigureSection
          title="How the seats are filled"
          notes={appointed ? undefined : <p>Election dates are calendar dates. No time of day or source timezone is recorded.</p>}
        >
          <DefinitionRows rows={rows} columns={2} />
        </FigureSection>
      ) : null}
    </>
  );
}

/** The chart takes one chamber or two. */
const isDrawable = (chambers: readonly Chamber[]): chambers is readonly [Chamber] | readonly [Chamber, Chamber] => chambers.length === 1 || chambers.length === 2;
