import type { HeadsList } from "@/lib/factbook/listed-heads";
import { highestOf, isBody, isOvertaken, officeTitle, sharedTitle, startAsKnown, type LeaderRow } from "./leaders";
import { withBelievedParties } from "./party-on-record";
import { alsoInWords, chairInWords, ciaNames, contestedInWords, isRefuted, isTopPost, lapsedInWords, lapsedPosts, outdatedInWords, POST_WORDS, startInPost, topPosts, type TopPost, type TopPosts } from "./top-posts";

/**
 * A country's stored officeholders as its page gives them. The page and every
 * file that carries officeholders read them here, so that no file states a
 * name, a party, a title or a first day the page has rejected.
 */
export interface Officeholders<R extends LeaderRow> {
  /** The two highest posts, from every source that names somebody for them. */
  posts: TopPosts;
  /** The rows a page would print, each with the title, the party and the first day it prints. Whoever no page names in a post has no row for it. */
  given: R[];
  /** The title of an office as the page prints it beside its holder. */
  titleOf: (office: string, type: string) => string;
  /** What the page says of the two highest posts beyond the names on record: whom the CIA names, and what is left out and why. */
  remarks: string[];
}

export interface OfficeholdersInput<R extends LeaderRow> {
  /** Everybody on record, current and former, as stored. */
  rows: readonly R[];
  /** The whole Government section of the Factbook. A part of it lets through what the rest contradicts. */
  government: unknown;
  /** The CIA's latest list of world leaders for the country. */
  list: HeadsList | null;
  /** The day of the cabinet roster behind the other posts. */
  rosterDay: string | null;
  /** YYYY-MM-DD. */
  today: string;
}

export function readOfficeholders<R extends LeaderRow>({ rows, government, list, rosterDay, today }: OfficeholdersInput<R>): Officeholders<R> {
  const believed = withBelievedParties(rows, government, today);
  const posts = topPosts(believed, government, today, list);
  const lapsed = lapsedPosts(posts, government, today);
  const titleOf = (office: string, type: string) => {
    const own = officeTitle(office, type);
    return isTopPost(type) && posts[type]?.each ? sharedTitle(own) : own;
  };
  const highest = highestOf(Object.values(posts));
  const over = new Set<string>(lapsed.map(({ type }) => type));
  const isGone = (row: R) => {
    if (!isTopPost(row.officeType)) return row.isCurrent && isOvertaken(row, highest, rosterDay);
    // Where the CIA names a person, a council is no one's name. Where nobody does, it stands.
    if (isBody(row.personName)) return posts[row.officeType] !== null;
    return row.isCurrent && (over.has(row.officeType) || (row.officeType === "head_of_government" && posts.head_of_state?.outdated !== undefined) || isRefuted(posts[row.officeType], row.personName));
  };
  const startOf = (row: R) => {
    if (!isTopPost(row.officeType)) return row.startDate;
    return row.isCurrent ? startInPost(posts[row.officeType], row).since : startAsKnown(row.startDate?.toString().slice(0, 10) ?? null);
  };
  return {
    posts,
    given: believed.filter((row) => !isGone(row)).map((row) => ({ ...row, officeName: titleOf(row.officeName, row.officeType), startDate: startOf(row) })),
    titleOf,
    remarks: remarksOnPosts(posts, lapsed),
  };
}

function remarksOnPosts(posts: TopPosts, lapsed: Parameters<typeof lapsedInWords>[0][]): string[] {
  const own = (Object.keys(posts) as TopPost[]).flatMap((type) => {
    const post = posts[type];
    if (!post) return [];
    return [contestedInWords(post, POST_WORDS[type]), post.chair && chairInWords(post.chair), post.outdated && outdatedInWords(post.outdated), post.also && alsoInWords(post.also, ` for the ${POST_WORDS[type]}`)].filter((line) => line != null);
  });
  return [...new Set([...ciaNames(posts).map(({ words }) => words), ...own, ...lapsed.map(lapsedInWords)])];
}
