import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { writtenDate } from "./dates";
import { postOf } from "./factbook-government";
import { postToday, type Holder, type LeaderRow, type PostToday } from "./leaders";

export type TopPost = "head_of_state" | "head_of_government";
export const POST_WORDS: Readonly<Record<TopPost, string>> = { head_of_state: "head of state", head_of_government: "head of government" };
const FIELDS = { head_of_state: "chief of state", head_of_government: "head of government" } as const;

/** The two highest posts of a country by the rule of its own page: where Wikidata and the Factbook name two people, both stand. */
export function topPosts(rows: readonly LeaderRow[], government: unknown, today: string): Record<TopPost, PostToday | null> {
  const read = (post: TopPost) => postToday(rows, post, postOf(government, FIELDS[post]), CIA_FACTBOOK_RETRIEVED_AT, today);
  return { head_of_state: read("head_of_state"), head_of_government: read("head_of_government") };
}

/** "The CIA World Factbook names Muhammad bin Salman, Crown Prince and Prime Minister, since September 27, 2022, as head of government." */
export function factbookNames(posts: Readonly<Record<TopPost, PostToday | null>>): { type: TopPost; words: string }[] {
  return (["head_of_state", "head_of_government"] as const).flatMap((type) => {
    const holder = namedByFactbook(posts[type]);
    return holder ? [{ type, words: `The CIA World Factbook names ${[holder.person, holder.post && holder.post.toLowerCase() !== POST_WORDS[type] ? holder.post : null, holder.since && `since ${writtenDate(holder.since)}`].filter(Boolean).join(", ")}, as ${POST_WORDS[type]}.` }] : [];
  });
}

/** The person the Factbook names for a post where the officeholder record has somebody else. */
export function namedByFactbook(post: PostToday | null): Holder | null {
  if (!post?.other) return null;
  return post.source === "cia" ? post.holder : post.other.holder;
}
