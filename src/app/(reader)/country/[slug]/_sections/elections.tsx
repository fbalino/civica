import Link from "next/link";
import type { ReactNode } from "react";

import { BarList, ElectionRounds } from "./figures";
import { chamberColors, type Chamber } from "@/components/charts/power/chamber";
import { CountrySection } from "@/components/country/CountrySection";
import { DataValueState } from "@/components/DataValueState";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { Note } from "@/components/editorial/Notice";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { formatChartValue, joinWords } from "@/lib/charts";
import { partyIdOf } from "@/lib/country/chambers";
import type { CandidateShare, PresidentialVote } from "@/lib/country/factbook-government";
import type { Cite } from "./notes";
import { daysAsHere, datedWords } from "@/lib/country/dates";
import { isPopular, isRenewal, remarkOn, unsettledInWords, voteAfter, votesInWords, type CountryElections, type ElectionLine } from "@/lib/country/elections";
import { NOT_POPULAR } from "@/lib/elections/turnout";
import { capital } from "@/lib/text/case";
import { electionNotes } from "./opening";

const percent = (share: number) => formatChartValue(share, { digits: 1, unit: "%" });
const largest = (shares: readonly CandidateShare[]) => shares.filter(({ remainder }) => !remainder).reduce((best, each) => (each.share > best.share ? each : best));

/** The vote in a sentence: who won, and by how much where there are two shares to subtract. */
function finding({ year, first, runoff, elected }: PresidentialVote): { title: string; margin: number | null } {
  const last = runoff ?? first;
  const winner = last.find(({ id }) => id === elected);
  if (!winner) return { title: `${year}: ${runoff ? "two rounds" : "the vote"}`, margin: null };
  if (!runoff) return { title: `${year}: ${winner.short} won ${percent(winner.share)} of the vote`, margin: null };
  const second = last.filter(({ id, remainder }) => id !== winner.id && !remainder).reduce((best, each) => Math.max(best, each.share), 0);
  const margin = Math.round((winner.share - second) * 10) / 10;
  const leader = largest(first);
  const by = `${margin.toFixed(1)} ${margin === 1 ? "point" : "points"}`;
  return { title: leader.id === winner.id ? `${year}: ${winner.short} led both rounds and won by ${by}` : `${year}: ${leader.short} led the first round, and ${winner.short} won the second by ${by}`, margin };
}

/** Votes of one day in one line: a president and both chambers are often elected together. */
function sameDay(lines: readonly ElectionLine[]) {
  const days = new Map<string, ElectionLine[]>();
  for (const line of lines) {
    const key = [line.about, line.date, line.state, line.turnout, line.source === "cia_factbook", line.state === "held" ? line.also?.date : "", isRenewal(line) ? line.how : ""].join(" ");
    days.set(key, [...(days.get(key) ?? []), line]);
  }
  return [...days.values()];
}

/** "Senate, members appointed", or "not elected" where some hold their seat in another way: the date a body was renewed, which nobody voted on. */
const renewed = (lines: readonly ElectionLine[]) => `${joinWords(lines.map(({ name }) => name.replace(/ election$/, "")))}, members ${lines[0].how}`;

/** Why a vote that was held has no turnout here. */
const noTurnout = (lines: readonly ElectionLine[]) => (lines.every((line) => !isPopular(line)) ? <DataValueState status="not_applicable" reason={NOT_POPULAR} /> : <DataValueState status="missing" label="Not on record" reason="International IDEA’s records, as Civica holds them, give no turnout for this vote." />);

export function electionsSection({ name, appointed, chambers, votes, unread, dates, elections: { held, passed, ahead, lapsed, quoted } }: {
  name: string;
  /** The legislature, where the source says that all its members are appointed. */
  appointed: string | null;
  chambers: readonly Chamber[];
  votes: readonly PresidentialVote[];
  /** A newer vote, in the source's words, that could not be read as shares. */
  unread: { year: number; text: string } | null;
  /** The days of the newest vote. */
  dates: { first: string; runoff: string | null } | null;
  elections: CountryElections;
}, cite: Cite): ReactNode {
  const colorOf = chamberColors(chambers);
  const dayOf = (vote: PresidentialVote, round: "first" | "runoff") => (dates && vote === votes[0] && dates.first.endsWith(String(vote.year)) && dates[round] ? daysAsHere(dates[round]) : undefined);
  const lines = [...[...ahead].reverse(), ...[...passed, ...lapsed, ...held].sort((a, b) => b.date.localeCompare(a.date))];
  const open = unsettledInWords({ lapsed: [], quoted });
  const days = sameDay(lines);
  const draw = (vote: PresidentialVote) => {
    const { title, margin } = finding(vote);
    const wear = (row: CandidateShare) => {
      const party = partyIdOf(row.party, chambers);
      return { ...row, color: party ? colorOf(party) : undefined };
    };
    if (!vote.runoff) {
      return (
        <BarList
          key={vote.year}
          beside
          title={title}
          description={<p>Single-round election for {vote.office}{dayOf(vote, "first") ? ` held on ${dayOf(vote, "first")}` : ""}, showing each candidate’s published share of the vote.</p>}
          measure="Share of the vote"
          rowName="Candidate"
          rows={vote.first.map(({ id, name: person, party, share }) => ({ id, label: party ? `${person} (${party})` : person, value: share }))}
          format={{ digits: 1, unit: "%" }}
          selected={vote.elected ?? undefined}
          source={<SourceLine notes={cite("cia")} />}
        />
      );
    }
    const marginNote = margin === null ? null : cite("margin")[0];
    return (
      <ElectionRounds
        key={vote.year}
        beside
        title={title}
        description={<p>Two-round election for {vote.office}, comparing candidate vote shares in the first round and the runoff.{margin === null ? null : <SourceMark notes={cite("margin")} />}</p>}
        first={{ name: "First round", date: dayOf(vote, "first"), shares: vote.first.map(wear) }}
        runoff={{ name: "Runoff", date: dayOf(vote, "runoff"), shares: vote.runoff.map((row) => ({ ...wear(row), color: wear(vote.first.find(({ id }) => id === row.id) ?? row).color })) }}
        elected={vote.elected ?? undefined}
        about={marginNote ? <p>{marginNote.name} Connecting bands track the same candidate between rounds and do not show how votes from eliminated candidates transferred.</p> : undefined}
        source={<SourceLine notes={cite("cia")} />}
      />
    );
  };
  const [newest, earlier] = unread ? [null, votes[0]] : votes;
  const shown = unread?.year ?? newest?.year;
  const after = shown === undefined ? null : voteAfter(held, shown);
  // Cabo Verde's result stands under 2020 in the source, which dates that vote 2021 itself.
  const misfiled = after !== null && (dates?.first.endsWith(after.date.slice(0, 4)) ?? false);
  return (
    <CountrySection
      id="elections"
      title="Elections"
      more={lines.length > 0 ? <Link href="/elections">Every country’s calendar</Link> : undefined}
      absent={lines.length + votes.length === 0 ? (open ? <>{open}</> : appointed ? <>The {appointed.replace(/^the /i, "")} is appointed, and no source on record dates a vote for {name}.</> : <>No source on record dates an election for {name}.</>) : undefined}
    >
      {after ? (
        <Note>
          {misfiled ? <>The CIA World Factbook gives this result under {shown} and dates the vote {daysAsHere(dates!.first)}.</> : <>The last vote on record is the {votesInWords([after], true)} of {datedWords(after)}. Civica holds no result of it, and shows the one of {shown}.</>}
          <SourceMark notes={cite(...(misfiled ? (["cia"] as const) : electionNotes([after])))} />
        </Note>
      ) : null}
      {newest ? draw(newest) : null}
      {unread ? (
        <FigureSection title={`${unread.year}: the result in the Factbook’s words`} notes={<p>Civica cannot read this entry as shares of the vote without a guess, so it stands as printed.</p>} source={<SourceLine notes={cite("cia")} />}>
          <p>“{unread.text}”</p>
        </FigureSection>
      ) : null}
      {earlier ? (
        <Disclosure summary={finding(earlier).title}>
          {draw(earlier)}
        </Disclosure>
      ) : null}
      {lines.length > 0 ? (
        <FigureSection
          title="Election dates"
          notes={open ? <p>{open}</p> : undefined}
          source={
            <SourceLine
              notes={cite(...new Set([...electionNotes(lines), ...(open ? (["cia"] as const) : [])]), ...(lines.some(({ turnout }) => turnout !== null) ? (["idea"] as const) : []))}
              about={
                <p>
                  Scheduled dates reflect published election calendars and may change, whereas estimated dates give only a projected year based on the statutory term length rather than an official timetable.
                  {lines.some((line) => line.how !== null && !isRenewal(line)) ? " Indirect elections are decided by a legislature or electoral college rather than by popular vote." : null}
                </p>
              }
              aboutLabel="About these dates"
            />
          }
        >
          <DataTable
            caption={`Elections, ${name}`}
            captionHidden
            limit={{ rows: 8, noun: "elections" }}
            rows={days}
            rowKey={([first]) => first.id}
            columns={[
              { id: "date", label: "Date", cell: ([first]) => capital(datedWords(first)) },
              { id: "name", label: "Election", cell: (day) => (isRenewal(day[0]) ? renewed(day) : <>{votesInWords(day)}{remarkOn(day[0]) ? <span className="country-record__when">, {remarkOn(day[0])}</span> : null}</>) },
              { id: "turnout", label: "Turnout", numeric: true, cell: (day) => (day[0].turnout !== null ? percent(day[0].turnout) : day[0].state === "held" ? noTurnout(day) : day[0].state === "passed" ? "No result yet" : day[0].state === "lapsed" ? <DataValueState status="missing" label="Not on record" reason="Nobody on record says whether this vote was held." /> : "To come") },
            ]}
          />
        </FigureSection>
      ) : null}
    </CountrySection>
  );
}
