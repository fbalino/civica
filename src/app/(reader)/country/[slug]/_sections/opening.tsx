import type { ReactNode } from "react";

import { SeatMeter } from "@/components/charts/inline";
import { AnswerStrip, type Answer } from "@/components/country/AnswerStrip";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import type { Chamber } from "@/components/charts/power/chamber";
import { chamberColors } from "@/components/charts/power/chamber";
import { chamberAnswer } from "@/lib/country/chamber-answer";
import { NO_PARTY_SEATS } from "@/lib/country/chambers";
import { nextElections, type ElectionLine } from "@/lib/country/elections";
import { lastChange, type Holder, type LeaderSource, type PostToday } from "@/lib/country/leaders";
import { joinWords } from "@/lib/charts";
import { formatPublicDate } from "@/lib/i18n/presentation";
import type { SourceNote } from "@/lib/provenance/source-notes";
import { NOTE_SOURCES, type Cite, type NoteKey, type PublisherKey } from "./notes";

/** "March 1, 2025", or as much of it as the source gives. */
export function writtenDate(date: string): string {
  if (date.length === 4) return date;
  if (date.length === 7) return formatPublicDate(`${date}-01`, { year: "numeric", month: "long" });
  return formatPublicDate(date, "long");
}

const NAMES: Readonly<Record<LeaderSource, string>> = { wikidata: "Wikidata", cia: "the CIA World Factbook" };
const named = ({ holder, source }: NonNullable<PostToday["other"]>) =>
  `${NAMES[source]} names ${holder.person}${holder.post ? `, ${holder.post}` : ""}${holder.since ? `, since ${writtenDate(holder.since)}` : ""}`;

export interface OpeningInput {
  head: PostToday | null;
  state: PostToday | null;
  chambers: readonly Chamber[];
  /** The publishers of the party seats, shown or held back, where the record names them. */
  seatSources: readonly ("ipu" | "wikidata")[];
  /** The legislature by its own name. */
  legislature: string | null;
  /** Chambers with party seats of no recorded publisher. */
  unnamed: readonly string[];
  /** Where the Factbook's own list of seats is in the Almanac. */
  partyList: string | null;
  /** What the Factbook says of a legislature Civica holds no seats for. */
  seatsInWords: string | null;
  ahead: readonly ElectionLine[];
  passed: readonly ElectionLine[];
  expects: { office: "executive" | "legislature"; when: string } | null;
}

function whoGoverns({ head, state }: OpeningInput, cite: Cite): Answer {
  const question = "Who governs";
  const post = head ?? state;
  if (!post) return { question, answer: null, absence: "No government on record" };
  const same = (a: PostToday, b: PostToday) => a.holder.person === b.holder.person;
  // Which of two posts has the power is not for this page to say, so both stand at one size.
  const second = head && state && !(same(head, state) && !head.other && !state.other) ? state : null;
  const role = !head ? "Head of state" : second || !state ? "Head of government" : "Head of state and head of government";
  return { question, ...told(post, role, cite), also: second ? told(second, "Head of state", cite) : undefined };
}

/** One post: its holder, or both people the sources name for it. */
function told(post: PostToday, role: string, cite: Cite): { answer: string; detail: ReactNode } {
  const marks = <SourceMark notes={cite(...sourcesOf(post))} />;
  if (post.other) return { answer: "Sources differ", detail: <>{role}: {named(post)}; {named(post.other)}.{marks}</> };
  return { answer: post.holder.person, detail: <>{inOffice(post, role)}{marks}</> };
}

/** "Prime Minister, Labour Party. Head of government since July 20, 2026." */
function inOffice({ holder: { post, party, since } }: PostToday, role: string): string {
  const title = [post, party].filter((part) => part && part.toLowerCase() !== role.toLowerCase()).join(", ");
  return `${title ? `${title}. ` : ""}${role}${since ? ` since ${writtenDate(since)}` : ""}.`;
}

const sourcesOf = ({ source, datedBy, other }: PostToday): LeaderSource[] => [...new Set([source, datedBy, ...(other ? [other.source] : [])])];

function lastTransfer({ head, state }: OpeningInput, cite: Cite): Answer {
  const question = "Last transfer of power";
  const post = lastChange([head, state]);
  if (!post) return { question, answer: null, absence: head?.other || state?.other ? "Sources differ on who holds office" : "No date on record" };
  const { holder, before, datedBy } = post;
  return {
    question,
    answer: writtenDate(holder.since!),
    detail: (
      <>
        {holder.person}
        {holder.post ? ` became ${holder.post}` : " took office"}.{head && state && head.holder.person !== state.holder.person ? " Of the two highest posts, it was the last to change hands." : null}{before ? <> {recordBefore(before)}</> : null}
        <SourceMark notes={cite(datedBy)} />
      </>
    ),
  };
}

const recordBefore = ({ person, party, since }: Holder) => `The record before: ${person}${party ? `, ${party}` : ""}${since ? `, from ${writtenDate(since)}` : ""}.`;

function whoControls({ chambers, legislature, seatSources, unnamed, seatsInWords, partyList }: OpeningInput, cite: Cite): Answer {
  const question = legislature ? `Who controls the ${legislature.replace(/^the /i, "")}` : "Who controls the legislature";
  if (chambers.length === 0) {
    return seatsInWords ? { question, answer: null, absence: "Party seats not on record", detail: <>{seatsInWords}<SourceMark notes={cite("cia")} /></> } : { question, answer: null, absence: "No legislature on record" };
  }
  const colorOf = chamberColors(chambers);
  const shown = chambers.filter(({ withheld, parties }) => !withheld && parties.length > 0);
  const hidden = chambers.filter((chamber) => !shown.includes(chamber));
  const answer = chamberAnswer(shown);
  const marks = <SourceMark notes={cite(...seatSources, "majority")} />;
  const reasons = [...new Set(hidden.map(({ withheld }) => withheld ?? NO_PARTY_SEATS))];
  const why = reasons.length === 1 && shown.length === 0 ? reasons[0] : hidden.map(({ name, withheld }) => `${name}: ${withheld ?? NO_PARTY_SEATS}`).join(" ");
  if (!answer) return { question, answer: null, absence: "Party seats not shown", detail: <>{why}<SourceMark notes={cite(...seatSources)} />{partyList ? <> <a href={partyList}>The Factbook’s list</a></> : null}</> };
  const idOf = (party: string) => shown.flatMap(({ parties }) => parties).find(({ name }) => name === party)?.id;
  const partial = hidden.length > 0;
  const unsigned = unnamed.length === 0 ? "" : chambers.length === 1 ? "The record names no publisher for these seats." : `The record names no publisher for the ${joinWords(unnamed.map((name) => name.replace(/^the /i, "")))}.`;
  return {
    question,
    answer: partial ? null : answer.headline,
    absence: `${answer.headline} in the ${shown[0].name}`,
    figure:
      answer.seats.length > 0 ? (
        <>
          {answer.seats.map(({ id, name, party, held, total }) => <SeatMeter key={id} name={answer.split ? party : name} held={held} total={total} color={colorOf(idOf(party) ?? party)} />)}
        </>
      ) : undefined,
    detail: <>{[answer.detail, why, unsigned].filter(Boolean).join(" ")}{marks}</>,
  };
}

function nextElection({ ahead, passed, expects }: OpeningInput, cite: Cite): Answer {
  const question = "Next national election";
  const next = nextElections(ahead);
  const factbook = expects ? <> For the {expects.office} the Factbook gives {expects.when}.</> : null;
  const gone = passed.length > 0 ? ` ${joinWords(passed.map(({ name, date }) => `${name}, ${writtenDate(date)}`))}: the date has passed and no result is on record yet.` : "";
  if (next.length === 0) {
    if (!expects) return { question, answer: null, absence: "No date on record", detail: gone ? <>{gone}<SourceMark notes={cite(...electionNotes(passed))} /></> : undefined };
    return { question, answer: expects.when, detail: <>The CIA World Factbook expects it for the {expects.office}. No other source on record gives a date.{gone}<SourceMark notes={cite("cia")} /></> };
  }
  const estimate = next[0].state === "estimate";
  const keys = electionNotes(next);
  const names = joinWords([...new Set(next.map(({ name }) => name))]);
  return {
    question,
    answer: estimate ? next[0].date.slice(0, 4) : writtenDate(next[0].date),
    detail: (
      <>
        {names}. {estimate ? "The year is an estimate from the length of the term." : "The date is on record and may still change."}
        {factbook}
        {gone}
        <SourceMark notes={cite(...keys, ...(expects ? (["cia"] as const) : []))} />
      </>
    ),
  };
}

/** Who dated these elections. An estimate is Civica's own sum on a published election. */
export const electionNotes = (lines: readonly ElectionLine[]): NoteKey[] => [
  ...new Set(lines.flatMap(({ source, state }): NoteKey[] => [...(source === NOTE_SOURCES.ipu ? (["ipu"] as const) : source === NOTE_SOURCES.wikidata ? (["wikidata"] as const) : []), ...(state === "estimate" ? (["term"] as const) : [])])),
];

/** The four answers, always in the same places. */
export function openingAnswers(input: OpeningInput, cite: Cite): ReactNode {
  const answers = [whoGoverns(input, cite), lastTransfer(input, cite), whoControls(input, cite), nextElection(input, cite)] as const;
  return <AnswerStrip answers={answers} source={<SourceLine notes={publishersOf(cite, input)} />} />;
}

/** The publishers the four answers named, once each. */
function publishersOf(cite: Cite, { head, state, chambers, seatSources, ahead, expects, seatsInWords }: OpeningInput): SourceNote[] {
  const post = head ?? state;
  const keys: (PublisherKey | null | undefined)[] = [...(post ? sourcesOf(post) : []), ...(state ? sourcesOf(state) : []), ...(chambers.length > 0 ? seatSources : seatsInWords ? (["cia"] as const) : []), ...electionNotes(nextElections(ahead)).filter((key) => key === "ipu" || key === "wikidata"), expects ? "cia" : null];
  return cite(...new Set(keys.filter((key) => key != null)));
}
