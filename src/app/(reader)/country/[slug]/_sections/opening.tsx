import type { ReactNode } from "react";

import { SeatMeter } from "@/components/charts/inline";
import type { Chamber } from "@/components/charts/power/chamber";
import { chamberColors, readChamber } from "@/components/charts/power/chamber";
import { AnswerStrip, type Answer } from "@/components/country/AnswerStrip";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { chamberAnswer } from "@/lib/country/chamber-answer";
import { NO_PARTY_SEATS } from "@/lib/country/chambers";
import { datedWords, writtenDate } from "@/lib/country/dates";
import { APPOINTED, nextElections, votesInWords, type ElectionLine } from "@/lib/country/elections";
import { lastChange, type Holder, type LeaderSource, type PostToday } from "@/lib/country/leaders";
import type { SourceNote } from "@/lib/provenance/source-notes";
import { NOTE_SOURCES, type Cite, type NoteKey, type PublisherKey } from "./notes";

const NAMES: Readonly<Record<LeaderSource, string>> = { wikidata: "Wikidata", cia: "The CIA World Factbook" };
const named = ({ holder, source }: NonNullable<PostToday["other"]>) =>
  `${NAMES[source]} names ${holder.person.replace(/\.$/, "")}${holder.post ? `, ${holder.post}` : ""}${holder.since ? `, since ${writtenDate(holder.since)}` : ""}.`;

export interface OpeningInput {
  head: PostToday | null;
  state: PostToday | null;
  /** The Factbook's last holders of a post whose term has ended, with nobody on record since. */
  lapsed: { title: string; person: string; until: string } | null;
  /** The source's own words on where authority rests, when it says that it is not where the posts are. */
  authority: string | null;
  chambers: readonly Chamber[];
  /** The publishers of the party seats, shown or held back, where the record names them. */
  seatSources: readonly ("ipu" | "wikidata")[];
  /** The legislature by its own name. */
  legislature: string | null;
  /** Ids of the chambers with party seats of no recorded publisher. */
  unsigned: readonly string[];
  /** The source says that nobody votes for any member. */
  allAppointed: boolean;
  /** Where the Factbook's own list of seats is in the Almanac. */
  partyList: string | null;
  /** What the Factbook says of a legislature Civica holds no seats for. */
  seatsInWords: string | null;
  ahead: readonly ElectionLine[];
  passed: readonly ElectionLine[];
  held: readonly ElectionLine[];
}

/** Said of seats by party that nobody has signed. They are drawn further down, and answer nothing. */
export const NO_PUBLISHER = "The record names no publisher for its seats by party.";

function whoGoverns({ head, state, lapsed, authority }: OpeningInput, cite: Cite): Answer {
  const question = "Who governs";
  if (!head && !state) return { question, answer: null, absence: "No government on record" };
  const same = (a: PostToday, b: PostToday) => a.holder.person === b.holder.person;
  const roles = { head: "Head of government", state: "Head of state", both: "Head of state and head of government" } as const;
  const both = head && state && same(head, state) && !head.other && !state.other;
  // Both stand at one size and in one order everywhere, the head of government first. Only where the source itself
  // says that authority rests with the head of state is that person read first.
  const stateFirst = authority !== null && state !== null && state.holder.person.split(" ").every((word) => authority.includes(word));
  const [first, second] = both ? [head, null] : (stateFirst ? [state, head] : [head, state]).filter((post) => post !== null);
  const roleOf = (post: PostToday) => (both ? roles.both : post === state ? roles.state : roles.head);
  const top = told(first!, roleOf(first!), cite);
  const gone = lapsed ? <> The last {lapsed.title.toLowerCase()} on record, {lapsed.person}, served until {writtenDate(lapsed.until)}.<SourceMark notes={cite("cia")} /></> : null;
  const says = authority ? <> The CIA World Factbook adds: {authority}<SourceMark notes={cite("cia")} /></> : null;
  if (!second) return { question, ...top, detail: <>{top.detail}{gone}{says}</> };
  const also = told(second, roleOf(second), cite);
  return { question, ...top, also: { ...also, detail: <>{also.detail}{says}</> } };
}

/** One post: its holder, or both people the sources name for it, at one size. */
function told(post: PostToday, role: string, cite: Cite): { answer: string; detail: ReactNode } {
  const marks = <SourceMark notes={cite(...sourcesOf(post))} />;
  if (post.other) return { answer: `${post.holder.person} or ${post.other.holder.person}`, detail: <>{role}: the sources differ. {named(post)} {named(post.other)}{marks}</> };
  return { answer: post.holder.person, detail: <>{inOffice(post, role)}{marks}</> };
}

/** "Prime Minister, Labour Party. Head of government since July 20, 2026." */
function inOffice({ holder: { post, party, since } }: PostToday, role: string): string {
  const title = [post, party].filter((part) => part && part.toLowerCase() !== role.toLowerCase()).join(", ");
  return `${title ? `${title}. ` : ""}${role}${since ? ` since ${writtenDate(since)}` : ""}.`;
}

const sourcesOf = ({ source, datedBy, other }: PostToday): LeaderSource[] => [...new Set([source, datedBy, ...(other ? [other.source] : [])])];

/** Which of the two highest posts changed hands last. That is all the record says: a ceremonial president counts as much as a premier. */
function lastAtTheTop({ head, state, lapsed }: OpeningInput, cite: Cite): Answer {
  const question = "Last change at the top";
  // One of the two posts has changed hands since, and nobody on record says when.
  if (lapsed) return { question, answer: null, absence: "No date on record", detail: <>The term of the last {lapsed.title.toLowerCase()} on record ended on {writtenDate(lapsed.until)}.<SourceMark notes={cite("cia")} /></> };
  const post = lastChange([head, state]);
  if (!post) return { question, answer: null, absence: head?.other || state?.other ? "The sources date it differently" : "No date on record" };
  const { holder, before, other } = post;
  const role = holder.post || (post === state ? "Head of state" : "Head of government");
  return {
    question,
    answer: writtenDate(holder.since!),
    detail: (
      <>
        {role}: {other ? `${holder.person} or ${other.holder.person}, as the sources differ` : holder.person.replace(/\.$/, "")}.{before ? <> {recordBefore(before)}</> : null}
        <SourceMark notes={cite(...(other ? sourcesOf(post) : [post.datedBy]))} />
      </>
    ),
  };
}

const recordBefore = ({ person, party, since }: Holder) => `The record before: ${person}${party ? `, ${party}` : ""}${since ? `, from ${writtenDate(since)}` : ""}.`;

function whoControls({ chambers, legislature, seatSources, unsigned, allAppointed, seatsInWords, partyList }: OpeningInput, cite: Cite): Answer {
  const question = legislature ? `Who controls the ${legislature.replace(/^the /i, "")}` : "Who controls the legislature";
  const list = partyList ? <> <a href={partyList}>The Factbook lists seats by party</a>.</> : null;
  if (allAppointed) return { question, answer: "All members are appointed", detail: <>{seatsInWords}<SourceMark notes={cite("cia")} /></> };
  if (chambers.length === 0) {
    return seatsInWords ? { question, answer: null, absence: partyList ? "Seats by party are in the Almanac" : "Party seats not on record", detail: <>{seatsInWords}{list}<SourceMark notes={cite("cia")} /></> } : { question, answer: null, absence: "No legislature on record" };
  }
  const colorOf = chamberColors(chambers);
  const problemOf = (chamber: Chamber) => readChamber(chamber).problem;
  const shown = chambers.filter((chamber) => !unsigned.includes(chamber.id) && problemOf(chamber) === null);
  const hidden = chambers.filter((chamber) => !shown.includes(chamber));
  const answer = chamberAnswer(shown);
  const reasonOf = (chamber: Chamber) => (unsigned.includes(chamber.id) ? NO_PUBLISHER : (problemOf(chamber) ?? NO_PARTY_SEATS));
  const reasons = [...new Set(hidden.map(reasonOf))];
  const why = reasons.length === 1 && shown.length === 0 ? reasons[0] : hidden.map((chamber) => `${chamber.name}: ${reasonOf(chamber).replace(/^The /, "the ")}`).join(" ");
  if (!answer) return { question, answer: null, absence: "Party seats not shown", detail: <>{why}<SourceMark notes={cite(...seatSources)} />{list}</> };
  const idOf = (party: string) => shown.flatMap(({ parties }) => parties).find(({ name }) => name === party)?.id;
  const partial = hidden.length > 0;
  return {
    question,
    answer: partial ? `${answer.headline} in the ${shown[0].name.replace(/^the /i, "")}` : answer.headline,
    figure:
      answer.seats.length > 0 ? (
        <>
          {answer.seats.map(({ id, name, party, held, total }) => <SeatMeter key={id} name={answer.split ? party : name} held={held} total={total} color={colorOf(idOf(party) ?? party)} />)}
        </>
      ) : undefined,
    detail: <>{[answer.detail, why].filter(Boolean).join(" ")}<SourceMark notes={cite(...seatSources, "majority")} />{partial ? list : null}</>,
  };
}

/** Who says so, and how firmly. */
const STANDING: Readonly<Partial<Record<ElectionLine["state"], string>>> = {
  dated: "The date is on record and may still change.",
  expected: "The CIA World Factbook expects it then.",
  estimate: "The year is an estimate from the length of the term.",
};

function nextElection({ ahead, passed, held, allAppointed, chambers, legislature }: OpeningInput, cite: Cite): Answer {
  const question = "Next election";
  const next = nextElections(ahead);
  const gone = passed.length > 0 ? <>{" "}{overdue(passed)}</> : null;
  if (next.length === 0) {
    const body = legislature ?? chambers[0]?.name;
    if (allAppointed) return { question, answer: null, absence: "No national election on record", detail: <>The {(body ?? "legislature").replace(/^the /i, "")} is appointed.{gone}<SourceMark notes={cite(...new Set<NoteKey>(["cia", ...electionNotes(passed)]))} /></> };
    if (gone) return { question, answer: null, absence: "No later date on record", detail: <>{gone}<SourceMark notes={cite(...electionNotes(passed))} /></> };
    const latest = held.filter(({ how }) => how !== APPOINTED).slice(0, 1);
    return { question, answer: null, absence: latest.length > 0 ? "No later date on record" : "No date on record", detail: latest.length > 0 ? <>The last one: {votesInWords(latest, true)}, {datedWords(latest[0])}.<SourceMark notes={cite(...electionNotes(latest))} /></> : undefined };
  }
  const [lead] = next;
  const exact = next.filter(({ date }) => date === lead.date);
  const inMonth = next.filter((each) => !exact.includes(each));
  const later = nextElections(ahead.filter((each) => !next.includes(each)));
  const words = datedWords(lead);
  return {
    question,
    answer: words.charAt(0).toUpperCase() + words.slice(1),
    detail: (
      <>
        {votesInWords(exact)}{inMonth.length > 0 ? `, and in ${writtenDate(inMonth[0].date)} ${votesInWords(inMonth, true)}` : ""}. {STANDING[lead.state]}
        {lead.also ? ` The Factbook gives ${datedWords(lead.also)}.` : null}
        {later.length > 0 ? ` After it: ${votesInWords(later, true)}, ${datedWords(later[0])}${later[0].state === "estimate" ? " (an estimate)" : ""}.` : null}
        {gone}
        <SourceMark notes={cite(...new Set([...electionNotes([...next, ...later, ...passed]), ...(lead.also ? (["cia"] as const) : [])]))} />
      </>
    ),
  };
}

/** Votes whose date has gone by without a result on record. */
export function overdue(passed: readonly ElectionLine[]): string {
  const days = [...new Set(passed.map(({ date }) => date))].map((date) => passed.filter((each) => each.date === date));
  return `Due already, with no result on record: ${days.map((lines) => `${votesInWords(lines, true)}, ${datedWords(lines[0])}`).join("; ")}.`;
}

/** Who dated these elections. An estimate is Civica's own sum on a published election. */
export const electionNotes = (lines: readonly ElectionLine[]): NoteKey[] => [
  ...new Set(lines.flatMap(({ source, state }): NoteKey[] => [...(source === NOTE_SOURCES.ipu ? (["ipu"] as const) : source === NOTE_SOURCES.wikidata ? (["wikidata"] as const) : source === NOTE_SOURCES.cia ? (["cia"] as const) : []), ...(state === "estimate" ? (["term"] as const) : [])])),
];

/** The four answers, always in the same places. */
export function openingAnswers(input: OpeningInput, cite: Cite): ReactNode {
  const used = new Set<PublisherKey>();
  // The line under the strip names every publisher a mark in it points to.
  const watched: Cite = (...keys) => {
    for (const key of keys) if (key in NOTE_SOURCES) used.add(key as PublisherKey);
    return cite(...keys);
  };
  const answers = [whoGoverns(input, watched), lastAtTheTop(input, watched), whoControls(input, watched), nextElection(input, watched)] as const;
  const sources: SourceNote[] = cite(...used);
  return <AnswerStrip answers={answers} source={<SourceLine notes={sources} />} />;
}
