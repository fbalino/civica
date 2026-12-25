import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { joinWords } from "@/lib/charts/words";
import { writtenDate } from "./dates";
import { postOf } from "./factbook-government";
import { highestOf, postToday, settlePosts, startAsKnown, type Holder, type LeaderSource, type LeaderRow, type PostToday } from "./leaders";

export type TopPost = "head_of_state" | "head_of_government";
export const POST_WORDS: Readonly<Record<TopPost, string>> = { head_of_state: "head of state", head_of_government: "head of government" };
const FIELDS = { head_of_state: "chief of state", head_of_government: "head of government" } as const;

export type TopPosts = Readonly<Record<TopPost, PostToday | null>>;
const POSTS = ["head_of_state", "head_of_government"] as const;

/** The two highest posts of a country by the rule of its own page: where Wikidata and the Factbook name two people, both stand. */
export function topPosts(rows: readonly LeaderRow[], government: unknown, today: string): TopPosts {
  const read = (post: TopPost) => postToday(rows, post, postOf(government, FIELDS[post]), CIA_FACTBOOK_RETRIEVED_AT, today);
  const { head, state } = settlePosts(read("head_of_government"), read("head_of_state"), POSTS.map((post) => postOf(government, FIELDS[post])?.since ?? null));
  return { head_of_state: state, head_of_government: head };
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
  const since = highestOf([post]).find(({ person }) => personName.startsWith(person))?.since ?? startAsKnown(stored);
  return { since, byFactbook: since !== null && since !== startAsKnown(stored, since) };
}

const withSince = ({ person, since }: Pick<Holder, "person" | "since">) => `${person}${since ? `, since ${writtenDate(since)}` : ""}`;

/** Where the sources agree on some of those who hold a post together, and differ on the rest. */
export function insteadInWords({ named, recorded }: NonNullable<PostToday["instead"]>): string {
  const factbook = `the CIA World Factbook names ${joinWords(named.map(withSince))}`;
  return recorded.length === 0 ? `Of the holders ${factbook} too.` : `The sources differ on ${recorded.length === 1 ? "one of them" : "some of them"}: Wikidata names ${joinWords(recorded.map(({ person }) => person))}, and ${factbook}.`;
}

const STILL_HAS: Readonly<Record<LeaderSource, string>> = { wikidata: "Wikidata still has", cia: "The CIA World Factbook, archived in January 2026, has" };

/** "Wikidata still has Tom Example, President since April 6, 2016, as head of government." */
export const outdatedInWords = ({ holder: { person, post, since }, source }: NonNullable<PostToday["outdated"]>): string => `${STILL_HAS[source]} ${person}, ${post}${since ? ` since ${writtenDate(since)}` : ""}, as head of government. Nobody is on record in that post since.`;

/** What Wikidata has in a post where the Factbook names a person: a council is no one's name. */
export const bodyInWords = (body: string): string => `Wikidata names no person, but the ${body} as a whole.`;

/** "The CIA World Factbook names Muhammad bin Salman, Crown Prince and Prime Minister, since September 27, 2022, as head of government." */
export function factbookNames(posts: TopPosts): { type: TopPost; words: string }[] {
  return POSTS.flatMap((type) => {
    const post = posts[type];
    if (post?.instead) return [{ type, words: `${post.holder.person} hold the post of ${POST_WORDS[type]} together. ${insteadInWords(post.instead)}` }];
    const holder = post?.body ? post.holder : namedByFactbook(post);
    if (!holder) return [];
    const { person, post: title, since } = holder;
    // One person in both posts is said once, in the same words for either.
    const both = post?.body !== undefined && POSTS.every((each) => posts[each]?.body === post.body && posts[each]?.holder.person === person);
    const words = `The CIA World Factbook names ${[person, title && title.toLowerCase() !== POST_WORDS[type] ? title : null, since && `since ${writtenDate(since)}`].filter(Boolean).join(", ")}, as ${both ? joinWords(POSTS.map((each) => POST_WORDS[each])) : POST_WORDS[type]}.`;
    return [{ type, words: post?.body ? `${words} ${bodyInWords(post.body)}` : words }];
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

/** The person the Factbook names for a post where the officeholder record has somebody else. */
export function namedByFactbook(post: PostToday | null): Holder | null {
  if (post?.instead) return post.instead.named[0];
  if (!post?.other) return null;
  return post.source === "cia" ? post.holder : post.other.holder;
}
