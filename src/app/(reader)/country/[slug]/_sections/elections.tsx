import Link from "next/link";
import type { ReactNode } from "react";

import { BarList } from "@/components/charts/distribution";
import { ElectionRounds } from "@/components/charts/power";
import { chamberColors, type Chamber } from "@/components/charts/power/chamber";
import { CountrySection } from "@/components/country/CountrySection";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { formatChartValue, joinWords } from "@/lib/charts";
import { partyIdOf } from "@/lib/country/chambers";
import type { ElectionLine } from "@/lib/country/elections";
import type { CandidateShare, PresidentialVote } from "@/lib/country/factbook-government";
import type { Cite } from "./notes";
import { writtenDate } from "./opening";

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

/** What a date is worth. One that was held needs no remark. */
const REMARK: Readonly<Record<ElectionLine["state"], string | null>> = {
  held: null,
  dated: "on record, may change",
  passed: "date passed, no result on record yet",
  estimate: "estimated from the length of the term",
};

/** Votes of one day in one line: a president and both chambers are often elected together. */
function sameDay(lines: readonly ElectionLine[]) {
  const days = new Map<string, { id: string; date: string; state: ElectionLine["state"]; names: string[]; turnout: number | null }>();
  for (const { id, date, state, name, turnout } of lines) {
    const when = state === "estimate" ? date.slice(0, 4) : date;
    const key = `${when} ${state} ${turnout}`;
    const day = days.get(key);
    if (day) day.names.push(name);
    else days.set(key, { id, date: when, state, names: [name], turnout });
  }
  return [...days.values()];
}

/** "Presidential, Senate and House of Representatives". The column already says that they are elections. */
const together = (names: readonly string[]) => joinWords([...new Set(names)].map((name) => name.replace(/ election$/, "")).sort((a, b) => Number(b === "Presidential") - Number(a === "Presidential")));

export function electionsSection({ name, chambers, votes, dates, held, passed, ahead }: {
  name: string;
  chambers: readonly Chamber[];
  votes: readonly PresidentialVote[];
  /** The days of the newest vote. */
  dates: { first: string; runoff: string | null } | null;
  held: readonly ElectionLine[];
  passed: readonly ElectionLine[];
  ahead: readonly ElectionLine[];
}, cite: Cite): ReactNode {
  const colorOf = chamberColors(chambers);
  const dayOf = (vote: PresidentialVote, round: "first" | "runoff") => (dates && vote === votes[0] && dates.first.endsWith(String(vote.year)) ? (dates[round] ?? undefined) : undefined);
  // Civica's calendar page has the ones further ahead.
  const lines = [...ahead.slice(0, 3).reverse(), ...passed, ...held];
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
          description={<p>Vote for {vote.office}{dayOf(vote, "first") ? `, ${dayOf(vote, "first")}` : ""}, in one round. The shares are the source’s own.</p>}
          measure="Share of the vote"
          rowName="Candidate"
          rows={vote.first.map(({ id, name: person, party, share }) => ({ id, label: party ? `${person} (${party})` : person, value: share }))}
          format={{ digits: 1, unit: "%" }}
          selected={vote.elected ?? undefined}
          source={<SourceLine notes={cite("cia")} />}
        />
      );
    }
    return (
      <ElectionRounds
        key={vote.year}
        beside
        title={title}
        description={<p>Vote for {vote.office}, in two rounds.{margin === null ? null : <> The margin is Civica’s arithmetic.<SourceMark notes={cite("margin")} /></>}</p>}
        first={{ name: "First round", date: dayOf(vote, "first"), shares: vote.first.map(wear) }}
        runoff={{ name: "Runoff", date: dayOf(vote, "runoff"), shares: vote.runoff.map((row) => ({ ...wear(row), color: wear(vote.first.find(({ id }) => id === row.id) ?? row).color })) }}
        elected={vote.elected ?? undefined}
        source={<SourceLine notes={cite("cia", "margin")} />}
      />
    );
  };
  const [newest, earlier] = votes;
  return (
    <CountrySection
      id="elections"
      title="Elections"
      more={lines.length > 0 ? <Link href="/elections">Every country’s calendar</Link> : undefined}
      absent={lines.length + votes.length === 0 ? <>No source on record dates an election for {name}.</> : undefined}
    >
      {newest ? draw(newest) : null}
      {earlier ? (
        <Disclosure summary={finding(earlier).title}>
          {draw(earlier)}
        </Disclosure>
      ) : null}
      {lines.length > 0 ? (
        <FigureSection
          title="Dates on record"
          notes={<p>An estimate gives a year, never a day. No date here is an official timetable.</p>}
          source={<SourceLine notes={cite("ipu", "wikidata", ...(lines.some(({ turnout }) => turnout !== null) ? (["idea"] as const) : []))} />}
        >
          <DataTable
            caption={`Elections, ${name}`}
            captionHidden
            limit={{ rows: 8, noun: "elections" }}
            rows={days}
            rowKey={({ id }) => id}
            columns={[
              { id: "date", label: "Date", cell: ({ date }) => writtenDate(date) },
              { id: "name", label: "Election", cell: ({ names, state }) => <>{together(names)}{REMARK[state] ? <span className="country-record__when">, {REMARK[state]}</span> : null}</> },
              { id: "turnout", label: "Turnout", numeric: true, cell: ({ turnout, state }) => (turnout === null ? (state === "held" || state === "passed" ? null : "To come") : percent(turnout)) },
            ]}
          />
        </FigureSection>
      ) : null}
    </CountrySection>
  );
}
