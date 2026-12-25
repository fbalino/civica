import type { ReactNode } from "react";

import { AmountBars } from "@/components/charts/inline";
import { DataTable } from "@/components/editorial/DataTable";
import { Note } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import type { ComparedPlace } from "@/lib/compare/compared";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { upcomingElectionEvents } from "@/lib/elections/calendar";
import { calendarDate, DATE_PASSED_LABEL, splitByElectionDate } from "@/lib/elections/date-status";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { seatCountLabel } from "@/lib/legislatures/seat-attribution";
import { compareColumns, type CompareRow } from "./CompareColumnHeader";

export type CompareElectionAvailability =
  /** Qualified elections in date order. */
  | { status: "available"; rows: readonly QualifiedElection[] }
  | { status: "temporarily_unavailable" };

export interface CompareElectionsProps {
  countries: readonly { place: ComparedPlace; electionAvailability: CompareElectionAvailability }[];
  /** Render date (YYYY-MM-DD) that decides which recorded dates have passed. */
  today?: string;
}

/** The latest contests with results that stand side by side, one row for each. */
const CONTESTS = ["Latest result", "The one before", "Two before"] as const;

const dateOf = ({ election: { electionDate } }: QualifiedElection) => (electionDate ? formatPublicDate(electionDate, "short") : "Date not recorded");
const nameOf = ({ election: { electionName } }: QualifiedElection) => electionName ?? "Election";

function EventSource({ audit }: QualifiedElection) {
  return audit.evidence.sourceId ? <SourceDot source={audit.evidence.sourceId} retrievedAt={audit.evidence.retrievedAt} /> : null;
}

function Future({ row }: { row: QualifiedElection }) {
  const { audit, election } = row;
  const [when, basis] =
    audit.temporalClass === "projection_due"
      ? [`Est. ${String(election.electionDate).slice(0, 4)}`, "from the length of a term"]
      : [dateOf(row), audit.sourceEventStatus === "tentative" ? "tentative in the source" : "in the source; the schedule is not confirmed"];
  return (
    <div className="compare-event">
      <b>{when}</b> <EventSource {...row} />
      <span className="compare-aside">
        {nameOf(row)}, {basis}
      </span>
    </div>
  );
}

function Contest({ row, color }: { row: QualifiedElection; color: string }) {
  const { election, results, audit } = row;
  const usesSeats = results.some(({ seatsWon }) => seatsWon != null);
  const amountOf = (result: (typeof results)[number]) => Number((usesSeats ? result.seatsWon : result.votesPercent) ?? 0);
  const top = [...results]
    .sort((a, b) => amountOf(b) - amountOf(a))
    .slice(0, 3)
    .filter((result) => amountOf(result) > 0);
  const { turnout, results: resultsFrom } = audit.fieldEvidence;
  return (
    <div className="compare-event">
      <b>{dateOf(row)}</b> <EventSource {...row} />
      <span className="compare-aside">{nameOf(row)}</span>
      <AmountBars
        stacked
        color={color}
        max={usesSeats ? undefined : 100}
        rows={top.map((result) => ({
          name: `${result.partyName ?? result.candidateName ?? "Not named"}${result.isWinner && !usesSeats ? ", elected" : ""}`,
          value: amountOf(result),
          text: usesSeats ? seatCountLabel(amountOf(result)) : `${amountOf(result).toFixed(1)}%`,
        }))}
      />
      <span className="compare-aside">
        {results.length > top.length ? `The first ${top.length} of ${results.length}. ` : null}
        {resultsFrom ? <>Results <SourceDot source={resultsFrom.sourceId} retrievedAt={resultsFrom.retrievedAt} /></> : null}
        {election.turnoutPercent != null ? (
          <>
            {resultsFrom ? " · " : null}
            {Number(election.turnoutPercent).toFixed(1)}% turned out
            {turnout ? <> <SourceDot source={turnout.sourceId} retrievedAt={turnout.retrievedAt} /></> : null}
          </>
        ) : null}
      </span>
    </div>
  );
}

/** When each country votes next, and how its last votes ended, contest beside contest. */
export function CompareElections({
  countries,
  today = calendarDate(new Date()),
}: CompareElectionsProps) {
  if (countries.length === 0) return null;
  const votes = countries.map(({ place, electionAvailability }) => {
    if (electionAvailability.status === "temporarily_unavailable") return { place, unavailable: true as const };
    const { rows } = electionAvailability;
    const { ahead, passed } = splitByElectionDate(
      upcomingElectionEvents(rows),
      ({ election, audit }) => ({ electionDate: election.electionDate, temporalClass: audit.temporalClass }),
      today,
    );
    const historical = rows.filter(({ audit }) => audit.temporalClass === "historical");
    return {
      place,
      unavailable: false as const,
      ahead: ahead.slice(0, 2),
      passed,
      historical,
      // The latest contests with compiled results, newest first.
      held: historical.filter(({ results }) => results.length > 0).slice(-CONTESTS.length).reverse(),
    };
  });
  type Votes = Extract<(typeof votes)[number], { unavailable: false }>;
  const outage = <span className="compare-absent">Election records are temporarily unavailable.</span>;
  const row = (id: string, label: string, cell: (country: Votes) => ReactNode): CompareRow => ({
    id,
    label,
    cells: votes.map((country) => (country.unavailable ? outage : cell(country))),
  });
  const known = votes.filter((country): country is Votes => !country.unavailable);

  return (
    <>
      <DataTable
        caption="The next and the latest votes"
        captionHidden
        narrow="columns"
        rows={[
          row("next", "Next vote", ({ ahead }) =>
            ahead.length > 0
              ? ahead.map((event) => <Future key={event.election.id} row={event} />)
              : <span className="compare-absent">No date and no estimate.</span>,
          ),
          ...(known.some(({ passed }) => passed.length > 0)
            ? [
                row("passed", DATE_PASSED_LABEL, ({ passed }) =>
                  passed.length > 0
                    ? passed.map((event) => (
                        <div key={event.election.id} className="compare-event">
                          <b>{dateOf(event)}</b> <EventSource {...event} />
                          <span className="compare-aside">{nameOf(event)}</span>
                        </div>
                      ))
                    : <span className="compare-absent">None.</span>,
                ),
              ]
            : []),
          ...CONTESTS.flatMap((label, index) =>
            index === 0 || known.some(({ held }) => held.length > index)
              ? [
                  row(`contest-${index}`, label, ({ place, held, historical }) =>
                    held[index] ? (
                      <Contest row={held[index]} color={place.color} />
                    ) : (
                      <span className="compare-absent">
                        {index > 0
                          ? "No earlier result is compiled."
                          : historical.length > 0
                            ? "Past votes are on record, but their results are not compiled."
                            : "No past vote is on record."}
                      </span>
                    ),
                  ),
                ]
              : [],
          ),
        ]}
        rowKey={({ id }) => id}
        columns={compareColumns(countries.map(({ place }) => place), "Vote")}
      />
      <Note>
        Election dates are calendar dates. No time of day or source timezone is recorded.
      </Note>
    </>
  );
}
