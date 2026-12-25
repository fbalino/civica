import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { joinWords } from "@/lib/charts/words";
import { writtenDate } from "./dates";
import { postOf } from "./factbook-government";
import { postToday, type Holder, type LeaderRow, type PostToday } from "./leaders";

export type TopPost = "head_of_state" | "head_of_government";
export const POST_WORDS: Readonly<Record<TopPost, string>> = { head_of_state: "head of state", head_of_government: "head of government" };
const FIELDS = { head_of_state: "chief of state", head_of_government: "head of government" } as const;

export type TopPosts = Readonly<Record<TopPost, PostToday | null>>;
const POSTS = ["head_of_state", "head_of_government"] as const;

/** The two highest posts of a country by the rule of its own page: where Wikidata and the Factbook name two people, both stand. */
export function topPosts(rows: readonly LeaderRow[], government: unknown, today: string): TopPosts {
  const read = (post: TopPost) => postToday(rows, post, postOf(government, FIELDS[post]), CIA_FACTBOOK_RETRIEVED_AT, today);
  return { head_of_state: read("head_of_state"), head_of_government: read("head_of_government") };
}

/** "The CIA World Factbook names Muhammad bin Salman, Crown Prince and Prime Minister, since September 27, 2022, as head of government." */
export function factbookNames(posts: TopPosts): { type: TopPost; words: string }[] {
  return POSTS.flatMap((type) => {
    const holder = namedByFactbook(posts[type]);
    return holder ? [{ type, words: `The CIA World Factbook names ${[holder.person, holder.post && holder.post.toLowerCase() !== POST_WORDS[type] ? holder.post : null, holder.since && `since ${writtenDate(holder.since)}`].filter(Boolean).join(", ")}, as ${POST_WORDS[type]}.` }] : [];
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
  const differ = held.filter(({ other }) => other !== null);
  const [state, head] = held;
  if (differ.length === 0 && head && state.holder.person === head.holder.person) return `${head.holder.person} is head of state and government`;
  const said = held.filter(({ other }) => other === null).map(({ type, holder }) => `${holder.person} is ${!holder.post || holder.post.toLowerCase() === POST_WORDS[type] ? POST_WORDS[type] : holder.post}`);
  if (differ.length > 0) said.push(`${said.length > 0 ? "the" : "The"} sources differ on who is ${joinWords(differ.map(({ type }) => POST_WORDS[type]))}`);
  return said.length > 0 ? said.join(", and ") : null;
}

/** The person the Factbook names for a post where the officeholder record has somebody else. */
export function namedByFactbook(post: PostToday | null): Holder | null {
  if (!post?.other) return null;
  return post.source === "cia" ? post.holder : post.other.holder;
}
