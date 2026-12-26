import type { ReactNode } from "react";

import { SeatMeter } from "@/components/charts/inline";
import type { Chamber } from "@/components/charts/power/chamber";
import { chamberColors } from "@/components/charts/power/chamber";
import { AnswerStrip, type Answer } from "@/components/country/AnswerStrip";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { joinWords } from "@/lib/charts/words";
import { whoControls } from "@/lib/country/chamber-answer";
import { datedWords, writtenDate } from "@/lib/country/dates";
import { APPOINTED, nextElections, thenInWords, unsettledInWords, votesInWords, type CountryElections, type ElectionLine } from "@/lib/country/elections";
import { alsoInWords, alsoOf, bodyInWords, chairInWords, contestedInWords, insteadInWords, namesIt, outdatedInWords, refutedInWords } from "@/lib/country/top-posts";
import { lastChange, sameDays, type Holder, type LeaderSource, type PostToday } from "@/lib/country/leaders";
import type { SourceNote } from "@/lib/provenance/source-notes";
import { NOTE_SOURCES, type Cite, type NoteKey, type PublisherKey } from "./notes";

const named = ({ holder, source }: NonNullable<PostToday["other"]>, post: PostToday) =>
  `${namesIt(source, post)} ${holder.person.replace(/\.$/, "")}${holder.post ? `, ${holder.post}` : ""}${holder.since ? `, since ${writtenDate(holder.since)}` : ""}.`;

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
  /** The source says that nobody votes for any member. */
  allAppointed: boolean;
  /** Where the Factbook's own list of seats is in the Almanac. */
  partyList: string | null;
  /** What the Factbook says of a legislature Civica holds no seats for. */
  seatsInWords: string | null;
  elections: CountryElections;
}

function whoGoverns({ head, state, lapsed, authority }: OpeningInput, cite: Cite): Answer {
  const question = "Who governs";
  if (!head && !state) return { question, answer: null, absence: "No government on record" };
  const same = (a: PostToday, b: PostToday) => a.holder.person === b.holder.person;
  const roles = { head: "Head of government", state: "Head of state", both: "Head of state and head of government" } as const;
  const both = head && state && same(head, state) && !head.other && !state.other;
  // Both stand at one size and in one order everywhere, the head of government first. Only where the source itself
  // says that authority rests with the head of state is that person read first.
  const stateFirst = authority !== null && state !== null && state.holder.person.split(" ").every((word) => authority.includes(word));
  const [first, second] = both ? [{ ...head, refuted: head.refuted ?? state.refuted }, null] : (stateFirst ? [state, head] : [head, state]).filter((post) => post !== null);
  const twoDates = both && !sameDays(head.holder.since, state.holder.since) && head.holder.since !== null && state.holder.since !== null;
  // Said of each post where one person holds both and the Factbook's days for them differ.
  const posts = { head_of_state: state, head_of_government: head };
  const alsoFor = (post: PostToday) => [...new Set([both || post === state ? alsoOf(posts, "head_of_state") : null, both || post !== state ? alsoOf(posts, "head_of_government") : null].filter((line) => line !== null))];
  const roleOf = (post: PostToday) => (both ? roles.both : post === state ? roles.state : roles.head);
  // One person can hold the two posts from different days.
  const top = twoDates
    ? { answer: head.holder.person, detail: <>{inOffice({ ...head, holder: { ...head.holder, since: null } }, `Head of state since ${writtenDate(state.holder.since!)}, and head of government since ${writtenDate(head.holder.since!)}`, alsoFor(head))}<SourceMark notes={cite(...new Set([...sourcesOf(head), ...sourcesOf(state)]))} /></> }
    : told(first!, roleOf(first!), alsoFor(first!), cite);
  const gone = lapsed ? <> The last {lapsed.title.toLowerCase()} on record, {lapsed.person}, served until {writtenDate(lapsed.until)}.<SourceMark notes={cite("cia")} /></> : null;
  const says = authority ? <> The CIA World Factbook adds: {authority}<SourceMark notes={cite("cia")} /></> : null;
  const outdated = state?.outdated ? <> {outdatedInWords(state.outdated)}<SourceMark notes={cite(state.outdated.source)} /></> : null;
  if (!second) return { question, ...top, detail: <>{top.detail}{outdated}{gone}{says}</> };
  const also = told(second, roleOf(second), alsoFor(second), cite);
  return { question, ...top, also: { ...also, detail: <>{also.detail}{says}</> } };
}

/** One post: its holder, or both people the sources name for it, at one size. */
function told(post: PostToday, role: string, also: readonly string[], cite: Cite): { answer: string; detail: ReactNode } {
  const marks = <SourceMark notes={cite(...new Set([...sourcesOf(post), ...(also.length > 0 ? (["cia"] as const) : [])]))} />;
  if (post.each) return { answer: post.holder.person, detail: <>{heldTogether(post, role)}{marks}</> };
  if (post.other) return { answer: `${post.holder.person} or ${post.other.holder.person}`, detail: <>{role}: the sources differ. {named(post, post)} {named(post.other, post)}{marks}</> };
  return { answer: post.holder.person, detail: <>{inOffice(post, role, also)}{marks}</> };
}

/** "Co-princes, together head of state: Ana Sample since May 14, 2017 and Tom Example since 2025." */
function heldTogether({ holder, each = [], instead, chair }: PostToday, role: string): string {
  const own = joinWords(each.map(({ person, since }) => `${person}${since ? ` since ${writtenDate(since)}` : ""}`));
  return `${holder.post}, together ${role.toLowerCase()}: ${own}.${chair ? ` ${chairInWords(chair)}` : ""}${instead ? ` ${insteadInWords(instead)}` : ""}`;
}

/** "Prime Minister, Labour Party. Head of government since July 20, 2026." */
function inOffice(held: PostToday, role: string, also: readonly string[]): string {
  const { holder: { post, party, since }, body, contested, refuted } = held;
  const title = [post, party].filter((part) => part && !role.toLowerCase().includes(part.toLowerCase())).join(", ");
  return `${title ? `${title}. ` : ""}${role}${since ? ` since ${writtenDate(since)}` : ""}.${also.map((line) => ` ${line}`).join("")}${body ? ` ${bodyInWords(body)}` : ""}${refuted ? ` ${refutedInWords(refuted)}` : ""}${contested ? ` ${contestedInWords(held, role.toLowerCase())}` : ""}`;
}

const sourcesOf = ({ source, datedBy, other, instead, body, contested, refuted, chair, also }: PostToday): LeaderSource[] => [...new Set([source, datedBy, ...(other ? [other.source] : []), ...(instead || contested || chair || also ? (["cia"] as const) : []), ...(body ? (["wikidata"] as const) : []), ...(refuted ? (["wikidata", "roster"] as const) : [])])];

/** Which of the two highest posts changed hands last. That is all the record says: a ceremonial president counts as much as a premier. */
function lastAtTheTop({ head, state, lapsed }: OpeningInput, cite: Cite): Answer {
  const question = "Last change at the top";
  // One of the two posts has changed hands since, and nobody on record says when.
  if (lapsed) return { question, answer: null, absence: "No date on record", detail: <>The term of the last {lapsed.title.toLowerCase()} on record ended on {writtenDate(lapsed.until)}.<SourceMark notes={cite("cia")} /></> };
  const post = lastChange([head, state]);
  if (!post) return { question, answer: null, absence: [head, state].some((each) => each?.other || each?.instead || each?.contested) ? "The sources date it differently" : "No date on record" };
  const { holder, before, other, also } = post;
  // A title that names no office is one of the two posts, and one person can hold both.
  const both = head !== null && head.holder.person === state?.holder.person;
  const role = both && /^(?:head of (?:state|government))?$/i.test(holder.post) ? "Head of state and government" : holder.post || (post === state ? "Head of state" : "Head of government");
  return {
    question,
    answer: writtenDate(holder.since!),
    detail: (
      <>
        {role}: {other ? `${holder.person} or ${other.holder.person}, as the sources differ` : holder.person.replace(/\.$/, "")}.{also ? ` ${alsoInWords(also)}` : null}{before ? <> {recordBefore(before)}</> : null}
        <SourceMark notes={cite(...(other ? sourcesOf(post) : new Set([post.datedBy, ...(also ? (["cia"] as const) : [])])))} />
      </>
    ),
  };
}

const recordBefore = ({ person, party, since }: Holder) => `The record before: ${person}${party ? `, ${party}` : ""}${since ? `, from ${writtenDate(since)}` : ""}.`;

function legislatureAnswer({ chambers, legislature, seatSources, allAppointed, seatsInWords, partyList }: OpeningInput, cite: Cite): Answer {
  const question = legislature ? `Who controls the ${legislature.replace(/^the /i, "")}` : "Who controls the legislature";
  const list = partyList ? <> <a href={partyList}>The Factbook lists seats by party</a>.</> : null;
  if (allAppointed) return { question, answer: "All members are appointed", detail: <>{seatsInWords}<SourceMark notes={cite("cia")} /></> };
  if (chambers.length === 0) {
    return seatsInWords ? { question, answer: null, absence: partyList ? "Seats by party are in the Almanac" : "Party seats not on record", detail: <>{seatsInWords}{list}<SourceMark notes={cite("cia")} /></> } : { question, answer: null, absence: "No legislature on record" };
  }
  const colorOf = chamberColors(chambers);
  const { answer, shown, why, remarks } = whoControls(chambers);
  if (!answer) return { question, answer: null, absence: "Party seats not shown", detail: <>{why}<SourceMark notes={cite(...seatSources)} />{list}</> };
  const idOf = (party: string) => shown.flatMap(({ parties }) => parties).find(({ name }) => name === party)?.id;
  const partial = shown.length < chambers.length || answer.past;
  return {
    question,
    answer: answer.headline,
    figure:
      answer.seats.length > 0 ? (
        <>
          {answer.seats.map(({ id, name, party, held, total, open }) => <SeatMeter key={id} name={answer.split ? party : name} held={held} total={total} open={open} color={colorOf(idOf(party) ?? party)} />)}
        </>
      ) : undefined,
    detail: <>{answer.detail}{remarks ? <> {remarks}{shown.some(({ vacant }) => vacant) ? <SourceMark notes={cite("cia")} /> : null}</> : null}{why ? ` ${why}` : null}<SourceMark notes={cite(...seatSources, "majority")} />{partial ? list : null}</>,
  };
}

/** Who says so, and how firmly. */
const STANDING: Readonly<Partial<Record<ElectionLine["state"], string>>> = {
  dated: "The date is on record and may still change.",
  expected: "The CIA World Factbook expects it then.",
  estimate: "The year is an estimate from the length of the term.",
};

function nextElection({ elections: { ahead, passed, held, lapsed, quoted }, allAppointed, chambers, legislature }: OpeningInput, cite: Cite): Answer {
  const question = "Next election";
  const next = nextElections(ahead);
  const gone = passed.length > 0 ? <>{" "}{overdue(passed)}</> : null;
  if (next.length === 0) {
    const latest = held.filter(({ how }) => how !== APPOINTED).slice(0, 1);
    const unsettled = unsettledInWords({ lapsed, quoted });
    const known = passed.length + latest.length + lapsed.length > 0;
    const said = [
      allAppointed ? `The ${(legislature ?? chambers[0]?.name ?? "legislature").replace(/^the /i, "")} is appointed.` : null,
      passed.length > 0 ? overdue(passed) : latest.length > 0 ? `The last one on record: ${votesInWords(latest, true)}, ${datedWords(latest[0])}.` : null,
      unsettled || null,
    ].filter((sentence) => sentence !== null);
    const sources = new Set<NoteKey>([...electionNotes(passed.length > 0 ? passed : latest), ...(allAppointed || unsettled ? (["cia"] as const) : [])]);
    return {
      question,
      answer: null,
      absence: known ? "No later date on record" : allAppointed ? "No national election on record" : "No date on record",
      detail: said.length > 0 ? <>{said.join(" ")}<SourceMark notes={cite(...sources)} /></> : undefined,
    };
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
        {later.length > 0 ? ` ${thenInWords(lead, later)}` : null}
        {gone}
        <SourceMark notes={cite(...new Set([...electionNotes([...next, ...later, ...passed]), ...(lead.also ? (["cia"] as const) : [])]))} />
      </>
    ),
  };
}

/** Votes whose date has gone by without a result on record. Of a year alone nobody can say that the day has passed. */
export function overdue(passed: readonly ElectionLine[]): string {
  const byDate = [...Map.groupBy(passed, datedWords)];
  const gone = byDate.filter(([when]) => !/^\d{4}$/.test(when)).map(([when, lines]) => `${votesInWords(lines, true)}, ${when}`);
  const inYear = byDate.filter(([when]) => /^\d{4}$/.test(when)).map(([year, lines]) => `Due in ${year}, with no result on record yet: ${votesInWords(lines, true)}.`);
  return [...(gone.length > 0 ? [`Due already, with no result on record: ${gone.join("; ")}.`] : []), ...inYear].join(" ");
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
  const answers = [whoGoverns(input, watched), lastAtTheTop(input, watched), legislatureAnswer(input, watched), nextElection(input, watched)] as const;
  const sources: SourceNote[] = cite(...used);
  return <AnswerStrip answers={answers} source={<SourceLine notes={sources} />} />;
}
