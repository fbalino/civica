import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { joinWords } from "@/lib/charts/words";
import { writtenDate } from "./dates";
import { votedBetween } from "./factbook-elections";
import { postOf } from "./factbook-government";
import type { HeadsList } from "@/lib/factbook/listed-heads";
import { besideList, highestOf, isBody, postToday, settlePosts, startAsKnown, withoutRefuted, type Holder, type LeaderSource, type LeaderRow, type PostToday } from "./leaders";

export type TopPost = "head_of_state" | "head_of_government";
export const POST_WORDS: Readonly<Record<TopPost, string>> = { head_of_state: "head of state", head_of_government: "head of government" };
const FIELDS = { head_of_state: "chief of state", head_of_government: "head of government" } as const;

export type TopPosts = Readonly<Record<TopPost, PostToday | null>>;
const POSTS = ["head_of_state", "head_of_government"] as const;
export const isTopPost = (type: string): type is TopPost => (POSTS as readonly string[]).includes(type);

/**
 * The two highest posts of a country by the rule of its own page: where
 * Wikidata and the CIA name two people, both stand. The CIA's word is the
 * archived Factbook's, or its list of world leaders where that is newer.
 */
export function topPosts(rows: readonly LeaderRow[], government: unknown, today: string, list: HeadsList | null): TopPosts {
  const read = (post: TopPost) => withoutRefuted(postToday(rows, post, postOf(government, FIELDS[post]), CIA_FACTBOOK_RETRIEVED_AT, today, (from, to) => votedBetween(government, post, from, to)), list);
  const { head, state } = settlePosts(read("head_of_government"), read("head_of_state"), POSTS.map((post) => postOf(government, FIELDS[post])?.since ?? null));
  const beside = (post: PostToday | null, type: TopPost) => besideList(post, postOf(government, FIELDS[type]), list, CIA_FACTBOOK_RETRIEVED_AT);
  // An older record of a president says nothing of today, and no list brings it back.
  return { head_of_state: beside(state, "head_of_state"), head_of_government: state?.outdated ? head : beside(head, "head_of_government") };
}

export interface PostStart {
  /** "2024-10-01", or the year or month alone where no more is known. */
  since: string | null;
  /** The record has no first day, or only its year or month, and the Factbook prints one. */
  byFactbook: boolean;
}

/** When the person of a stored row took one of the two highest posts, as every page and list dates it. */
export function startInPost(post: PostToday | null, { personName, startDate }: Pick<LeaderRow, "personName" | "startDate">): PostStart {
  const stored = startDate?.toString().slice(0, 10) ?? null;
  if (post?.contested) return { since: null, byFactbook: false };
  const since = highestOf([post]).find(({ person }) => personName.startsWith(person))?.since ?? startAsKnown(stored);
  return { since, byFactbook: since !== null && since !== startAsKnown(stored, since) };
}

type NamedRow = { personId: string; personName: string; officeName: string; officeType: string };

/** Whether a stored row is under a name the CIA's list refutes. No page prints it. */
export const isRefuted = (post: PostToday | null, personName: string): boolean => post?.refuted !== undefined && personName.startsWith(post.refuted.record.person);

/**
 * The stored rows of one country's two highest posts, with the CIA's holder in
 * place of a name its list refutes, and of a council where `councils` is set.
 * Somebody with a row of their own keeps one identity over both. `byCia` marks
 * the rows whose name is not the record's.
 */
export function underGivenNames<R extends NamedRow>(rows: readonly R[], posts: TopPosts, { councils }: { councils: boolean }): (R & { byCia?: true })[] {
  const standIn = ({ officeType, personName }: R): Holder | null => {
    const post = posts[officeType as TopPost];
    return post && (isRefuted(post, personName) || (councils && post.body && isBody(personName))) ? post.holder : null;
  };
  return rows.map((row) => {
    const holder = standIn(row);
    if (!holder) return row;
    const own = rows.find((other) => !standIn(other) && other.personName === holder.person);
    return { ...row, personId: own?.personId ?? row.personId, personName: holder.person, officeName: holder.post || row.officeName, byCia: true as const };
  });
}

const withSince = ({ person, since }: Pick<Holder, "person" | "since">) => `${person}${since ? `, since ${writtenDate(since)}` : ""}`;

/** Where the sources agree on some of those who hold a post together, and differ on the rest. */
export function insteadInWords({ named, recorded }: NonNullable<PostToday["instead"]>): string {
  const factbook = `the CIA World Factbook names ${joinWords(named.map(withSince))}`;
  return recorded.length === 0 ? `Of the holders ${factbook} too.` : `The sources differ on ${recorded.length === 1 ? "one of them" : "some of them"}: Wikidata names ${joinWords(recorded.map(({ person }) => person))}, and ${factbook}.`;
}

/** "In January 2026 the CIA World Factbook named Ana Sample as chairperson, since July 16, 2025. The chair rotates every 8 months." */
export const chairInWords = ({ person, since, turn }: NonNullable<PostToday["chair"]>): string =>
  `In January 2026 the CIA World Factbook named ${person} as chairperson${since ? `, since ${writtenDate(since)}` : ""}.${turn ? ` The chair rotates every ${turn}.` : ""}`;

const STILL_HAS: Readonly<Record<LeaderSource, string>> = { wikidata: "Wikidata still has", cia: "The CIA World Factbook, archived in January 2026, has", roster: "The CIA’s list of world leaders has" };

/** "Wikidata still has Tom Example, President since April 6, 2016, as head of government." */
export const outdatedInWords = ({ holder: { person, post, since }, source }: NonNullable<PostToday["outdated"]>): string => `${STILL_HAS[source]} ${person}, ${post}${since ? ` since ${writtenDate(since)}` : ""}, as head of government, and names nobody after that.`;

/** "The CIA’s list of world leaders of November 3, 2026 names". The list prints no first day: one beside its name is the Factbook's, which then names the person too. */
export function namesIt(source: LeaderSource, { list, datedBy }: Pick<PostToday, "list" | "datedBy">): string {
  if (source === "wikidata") return "Wikidata names";
  if (source === "cia" || !list) return "The CIA World Factbook names";
  const listed = `CIA’s list of world leaders of ${writtenDate(list.listedOn)}`;
  return datedBy === "cia" ? `The CIA World Factbook and the ${listed} name` : `The ${listed} names`;
}

/** Why a post has a holder and no first day: "Wikidata has Ana Sample as head of state since October 17, 2022, but in January 2026 the CIA World Factbook still named Tom Example." */
export const contestedInWords = ({ holder, contested }: Pick<PostToday, "holder" | "contested">, role: string): string | null => contested ? `Wikidata has ${holder.person} as ${role} since ${writtenDate(contested.since)}, but in January 2026 the CIA World Factbook still named ${contested.named.person}.` : null;

/** Why another day stands in another source: "The CIA World Factbook gives January 25, 2023." `of` says for which of two posts. */
export function alsoInWords({ since, isLaterTerm, as }: NonNullable<PostToday["also"]>, of = ""): string {
  if (as) return `The CIA World Factbook lists the same person as ${as} since ${writtenDate(since)}.`;
  return `The CIA World Factbook ${isLaterTerm ? `counts${of} from the term that began on ${writtenDate(since)}` : `gives ${writtenDate(since)}${of}`}.`;
}

/** The same for one of the two highest posts. Where one person holds both, and the Factbook's day is not the same for each, it says for which. */
export function alsoOf(posts: TopPosts, type: TopPost): string | null {
  const { [type]: post, [type === "head_of_state" ? "head_of_government" : "head_of_state"]: other } = posts;
  if (!post?.also) return null;
  const isAlike = post.holder.person !== other?.holder.person || (post.also.since === other.also?.since && post.holder.since === other.holder.since);
  return alsoInWords(post.also, isAlike ? "" : ` for the ${POST_WORDS[type]}`);
}

/** What Wikidata has in a post where the CIA names a person: a council is no one's name. */
export const bodyInWords = (body: string): string => `Wikidata names no person, but the ${body} as a whole.`;

/** Why a name on record is not printed. The list says who holds the post, and the sentence does too. */
export const refutedInWords = ({ record: { post }, listed, listedOn }: NonNullable<PostToday["refuted"]>): string =>
  `The name Wikidata gives for the ${post.toLowerCase()} is not shown, because the CIA’s list of world leaders of ${writtenDate(listedOn)} names ${listed} in that post.`;

/** "The CIA World Factbook names Muhammad bin Salman, Crown Prince and Prime Minister, since September 27, 2022, as head of government." The same for its list of world leaders. */
export function ciaNames(posts: TopPosts): { type: TopPost; words: string }[] {
  return POSTS.flatMap((type) => {
    const post = posts[type];
    if (post?.instead) return [{ type, words: `${post.holder.person} hold the post of ${POST_WORDS[type]} together. ${insteadInWords(post.instead)}` }];
    const holder = post?.body || post?.refuted ? post.holder : namedByCia(post);
    if (!post || !holder) return [];
    const { person, post: title, since } = holder;
    // One person in both posts is said once, in the same words for either.
    const both = post.body !== undefined && POSTS.every((each) => posts[each]?.body === post.body && posts[each]?.holder.person === person);
    const words = `${namesIt(post.source === "roster" ? "roster" : "cia", post)} ${[person, title && title.toLowerCase() !== POST_WORDS[type] ? title : null, since && `since ${writtenDate(since)}`].filter(Boolean).join(", ")}, as ${both ? joinWords(POSTS.map((each) => POST_WORDS[each])) : POST_WORDS[type]}.`;
    return [{ type, words: [words, post.body && bodyInWords(post.body), post.refuted && refutedInWords(post.refuted)].filter(Boolean).join(" ") }];
  });
}

/** The last holder of a post whose term is over, with nobody on record since. */
export interface LapsedPost {
  type: TopPost;
  title: string;
  person: string;
  until: string;
}

/** The terms the Factbook gives an end that has gone by, whoever is on record since. */
export function postsOver(government: unknown, today: string): LapsedPost[] {
  return POSTS.flatMap((type) => {
    const printed = postOf(government, FIELDS[type]);
    return printed?.until && printed.until < today ? [{ type, title: printed.title, person: printed.person, until: printed.until }] : [];
  });
}

/** Those of them with nobody in office on record: an older record of a post names nobody. */
export const lapsedPosts = (posts: TopPosts, government: unknown, today: string): LapsedPost[] => postsOver(government, today).filter(({ type }) => !posts[type]);

/** "The term of the last captains regent on record, A and B, ended on March 31, 2026." */
export const lapsedInWords = ({ title, person, until }: LapsedPost): string => `The term of the last ${title.toLowerCase()} on record, ${person}, ended on ${writtenDate(until)}.`;

/** "Ana Sample is President, and Leo Example is Prime Minister". Where the sources name two people for a post, it says that and no name. */
export function postsFinding(posts: TopPosts): string | null {
  const held = POSTS.flatMap((type) => (posts[type] ? [{ type, ...posts[type] }] : []));
  const differ = held.filter(({ other, instead }) => other !== null || instead);
  const many = ({ each, holder }: Pick<PostToday, "each" | "holder">) => each !== undefined || /^Members of /.test(holder.post);
  const [state, head] = held;
  if (differ.length === 0 && head && state.holder.person === head.holder.person) return `${head.holder.person} is head of state and government`;
  const said = held.filter((post) => !differ.includes(post)).map(({ type, holder, each }) => `${holder.person} ${many({ each, holder }) ? "are" : "is"} ${!holder.post || holder.post.toLowerCase() === POST_WORDS[type] ? POST_WORDS[type] : holder.post}`);
  if (differ.length > 0) said.push(`${said.length > 0 ? "the" : "The"} sources differ on who is ${joinWords(differ.map(({ type }) => POST_WORDS[type]))}`);
  return said.length > 0 ? said.join(", and ") : null;
}

/** The person the CIA names for a post where the officeholder record has somebody else. */
export function namedByCia(post: PostToday | null): Holder | null {
  if (post?.instead) return post.instead.named[0];
  if (!post?.other) return null;
  return post.source === "wikidata" ? post.other.holder : post.holder;
}
