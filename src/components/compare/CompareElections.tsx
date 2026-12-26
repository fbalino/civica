import type { ReactNode } from "react";

import { AmountBars } from "@/components/charts/inline";
import { DataTable } from "@/components/editorial/DataTable";
import { InfoNote } from "@/components/sources/InfoNote";
import { SourceDot } from "@/components/SourceDot";
import type { ComparedPlace } from "@/lib/compare/compared";
import { CONTESTS, latestContests, type ContestKind, type StoredChamber } from "@/lib/compare/contests";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { APPOINTED, isRenewal, monthOnly, remarkOn, unsettledInWords, votesInWords, votingDays, whenInWords, type CountryElections, type ElectionLine } from "@/lib/country/elections";
import { passedVotesHeading } from "@/lib/elections/date-status";
import { borrowedTurnouts } from "@/lib/elections/turnout";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { seatCountLabel } from "@/lib/legislatures/seat-attribution";
import { compareColumns, type CompareRow } from "./CompareColumnHeader";

export type CompareElectionAvailability =
  /** Qualified elections in date order, and what is behind and ahead by the rule every page shares. */
  | { status: "available"; rows: readonly QualifiedElection[]; outlook: CountryElections }
  | { status: "temporarily_unavailable" };

export interface CompareElectionsProps {
  countries: readonly {
    place: ComparedPlace;
    electionAvailability: CompareElectionAvailability;
    /** Tell which chamber a vote filled. Null while they cannot be read. */
    chambers: readonly StoredChamber[] | null;
  }[];
}

const dateOf = ({ election: { electionDate } }: QualifiedElection) => (electionDate ? formatPublicDate(electionDate, "long") : "Date unknown");
const nameOf = ({ election: { electionName } }: QualifiedElection) => electionName ?? "Election";

function EventSource({ audit }: QualifiedElection) {
  return audit.evidence.sourceId ? <SourceDot source={audit.evidence.sourceId} retrievedAt={audit.evidence.retrievedAt} /> : null;
}

/** One day ahead or gone by: when, what is voted on, and who says so. */
function VotingDay({ day }: { day: readonly ElectionLine[] }) {
  const [first] = day;
  return (
    <div className="compare-event">
      <b>{whenInWords(first)}</b> {first.source ? <SourceDot source={first.source} retrievedAt={first.retrievedAt} /> : null}
      <span className="compare-aside">
        {[`${votesInWords(day)}, ${remarkOn(first)}`, monthOnly(day)].filter(Boolean).join("; ")}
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
        {results.length > top.length ? `Top ${top.length} of ${results.length} shown. ` : null}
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

const NO_RESULT: Readonly<Record<ContestKind, string>> = { presidency: "no result", lower: "no result by party", upper: "no result by party", other: "no result" };
/** What is known where no result is: whether there is such an office, and the day of its last vote. */
const absenceOf = (kind: ContestKind, { hasUpper, open, howOf }: { hasUpper: boolean; open: Partial<Record<ContestKind, QualifiedElection>>; howOf: HowOf }) => {
  if (kind === "upper" && !hasUpper) return "No data on an upper chamber.";
  const vote = open[kind];
  return vote ? withoutResult(vote, howOf(vote), NO_RESULT[kind]) : "No election of this kind in Civica’s data.";
};
/** How the body of a stored vote was filled where voters did not do it themselves: "indirect", or its members were appointed. */
type HowOf = (vote: QualifiedElection) => string | null;
const renewedOn = (vote: QualifiedElection, how: string | null) => `Its members ${how === APPOINTED ? "were appointed" : "took their seats"} on ${dateOf(vote)}`;
const withoutResult = (vote: QualifiedElection, how: string | null, missing: string) =>
  isRenewal({ how }) ? `${renewedOn(vote, how)}. Nobody voted.` : `Voted on ${dateOf(vote)}${how ? ` (${how})` : ""}. Civica has ${missing}.`;

/** When each country votes next, and how its last votes ended, contest beside contest. */
export function CompareElections({ countries }: CompareElectionsProps) {
  if (countries.length === 0) return null;
  const votes = countries.map(({ place, electionAvailability, chambers }) => {
    if (electionAvailability.status === "temporarily_unavailable") return { place, unavailable: true as const };
    const { rows, outlook } = electionAvailability;
    const borrowed = borrowedTurnouts(rows);
    return {
      place,
      unavailable: false as const,
      ahead: votingDays(outlook.ahead).slice(0, 2),
      passed: votingDays(outlook.passed),
      unsettled: unsettledInWords(outlook),
      ...latestContests(
        rows.map((row) => (borrowed.has(row.election.id) ? { ...row, election: { ...row.election, turnoutPercent: null } } : row)),
        chambers ?? [],
      ),
      howOf: ((vote) => outlook.held.find(({ id }) => id === vote.election.id)?.how ?? null) satisfies HowOf,
      hasUpper: chambers === null || chambers.some(({ chamberType }) => chamberType?.toLowerCase() === "upper"),
    };
  });
  type Votes = Extract<(typeof votes)[number], { unavailable: false }>;
  const outage = <span className="compare-absent">Election data is temporarily unavailable.</span>;
  const row = (id: string, label: string, cell: (country: Votes) => ReactNode): CompareRow => ({
    id,
    label,
    cells: votes.map((country) => (country.unavailable ? outage : cell(country))),
  });
  const known = votes.filter((country): country is Votes => !country.unavailable);

  return (
    <>
      <DataTable
        caption="The next and latest elections"
        captionHidden
        narrow="columns"
        rows={[
          row("next", "Next election", ({ ahead, unsettled }) => (
            <>
              {ahead.length > 0 ? ahead.map((day) => <VotingDay key={day[0].id} day={day} />) : <span className="compare-absent">No date or estimate.</span>}
              {unsettled ? <span className="compare-aside"> {unsettled}</span> : null}
            </>
          )),
          ...(known.some(({ passed }) => passed.length > 0)
            ? [
                row(
                  "passed",
                  passedVotesHeading(known.flatMap(({ passed }) => passed.flat())),
                  ({ passed }) =>
                    passed.length > 0
                      ? passed.map((day) => <VotingDay key={day[0].id} day={day} />)
                      : <span className="compare-absent">None.</span>,
                ),
              ]
            : []),
          ...CONTESTS.flatMap(({ kind, label }) =>
            known.some(({ latest, open }) => latest[kind] || ((kind === "lower" || kind === "upper") && open[kind]))
              ? [
                  row(`contest-${kind}`, label, (country) => {
                    const [held, later] = [country.latest[kind], country.open[kind]];
                    return held ? (
                      <>
                        <Contest row={held} place={country.place} />
                        {later ? <span className="compare-aside">{isRenewal({ how: country.howOf(later) }) ? `${renewedOn(later, country.howOf(later))}, and nobody voted.` : `There was a later election on ${dateOf(later)}, for which Civica has ${NO_RESULT[kind]}.`}</span> : null}
                      </>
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
          ...(known.length > 0 && known.every(({ latest, open }) => Object.keys(latest).length === 0 && !open.lower && !open.upper)
            ? [
                row("contest-none", "Latest election", ({ open, howOf }) => {
                  const last = open.presidency ?? open.other;
                  return <span className="compare-absent">{last ? withoutResult(last, howOf(last), "no result") : "No past election in Civica’s data."}</span>;
                }),
              ]
            : []),
        ]}
        rowKey={({ id }) => id}
        columns={compareColumns(countries.map(({ place }) => place), "Election")}
      />
      <div className="source-line-bar">
        <span>Sources are shown beside each date and result.</span>
        <InfoNote label="About these dates">
          <p>Election dates are calendar days, with no time or time zone.</p>
        </InfoNote>
      </div>
    </>
  );
}
