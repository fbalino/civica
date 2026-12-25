import type { ReactNode } from "react";

import { AmountBars } from "@/components/charts/inline";
import { DataTable } from "@/components/editorial/DataTable";
import { Note } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import type { ComparedPlace } from "@/lib/compare/compared";
import { CONTESTS, latestContests, type ContestKind, type StoredChamber } from "@/lib/compare/contests";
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
  countries: readonly {
    place: ComparedPlace;
    electionAvailability: CompareElectionAvailability;
    /** Tell which chamber a vote filled. Null while they cannot be read. */
    chambers: readonly StoredChamber[] | null;
  }[];
  /** Render date (YYYY-MM-DD) that decides which recorded dates have passed. */
  today?: string;
}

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

/** One vote. Every bar runs to all the seats it filled, or to all the votes. */
function Contest({ row, place: { name, color } }: { row: QualifiedElection; place: ComparedPlace }) {
  const { election, results, audit } = row;
  const usesSeats = results.some(({ seatsWon }) => seatsWon != null);
  const amountOf = (result: (typeof results)[number]) => Number((usesSeats ? result.seatsWon : result.votesPercent) ?? 0);
  const top = [...results]
    .sort((a, b) => amountOf(b) - amountOf(a))
    .slice(0, 3)
    .filter((result) => amountOf(result) > 0);
  const filled = usesSeats ? results.reduce((sum, { seatsWon }) => sum + (seatsWon ?? 0), 0) : null;
  const { turnout, results: resultsFrom } = audit.fieldEvidence;
  return (
    <div className="compare-event">
      <span className="compare-event__country">{name}</span>
      <b>{dateOf(row)}</b> <EventSource {...row} />
      <span className="compare-aside">{nameOf(row)}</span>
      <AmountBars
        stacked
        color={color}
        max={filled ?? 100}
        rows={top.map((result) => ({
          name: `${result.partyName ?? result.candidateName ?? "Not named"}${result.isWinner && !usesSeats ? ", elected" : ""}`,
          value: amountOf(result),
          text: usesSeats ? seatCountLabel(amountOf(result)) : `${amountOf(result).toFixed(1)}%`,
        }))}
      />
      <span className="compare-aside">
        {filled === null ? null : `A full bar is the ${seatCountLabel(filled)} in these results. `}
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

const absenceOf = (kind: ContestKind, { hasUpper }: { hasUpper: boolean }) =>
  kind === "upper" && !hasUpper ? "It has no upper chamber on record." : "No result is compiled.";

/** When each country votes next, and how its last votes ended, contest beside contest. */
export function CompareElections({
  countries,
  today = calendarDate(new Date()),
}: CompareElectionsProps) {
  if (countries.length === 0) return null;
  const votes = countries.map(({ place, electionAvailability, chambers }) => {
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
      latest: latestContests(rows, chambers ?? []),
      hasUpper: chambers === null || chambers.some(({ chamberType }) => chamberType?.toLowerCase() === "upper"),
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
          ...CONTESTS.flatMap(({ kind, label }) =>
            known.some(({ latest }) => latest[kind])
              ? [
                  row(`contest-${kind}`, label, (country) => {
                    const held = country.latest[kind];
                    return held ? (
                      <Contest row={held} place={country.place} />
                    ) : (
                      <span className="compare-absent">
                        <span className="compare-event__country">{country.place.name}</span>
                        {absenceOf(kind, country)}
                      </span>
                    );
                  }),
                ]
              : [],
          ),
          ...(known.length > 0 && known.every(({ latest }) => Object.keys(latest).length === 0)
            ? [
                row("contest-none", "Latest result", ({ historical }) => (
                  <span className="compare-absent">
                    {historical.length > 0 ? "Past votes are on record, but their results are not compiled." : "No past vote is on record."}
                  </span>
                )),
              ]
            : []),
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
