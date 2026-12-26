import type { ChartDate } from "@/lib/charts/dates";
import type { LeaderDirectoryRow } from "@/lib/leaders/directory";
import { officeTitle } from "@/lib/country/leaders";
import type { HeadsList } from "@/lib/factbook/listed-heads";
import { lapsedPosts, namedByCia, startInPost, TOP_POSTS, topPosts, underGivenNames, type TopPost, type TopPosts } from "@/lib/country/top-posts";

type Row = Pick<LeaderDirectoryRow, "personId" | "personName" | "officeName" | "officeType" | "startDate" | "jurisdictionId" | "jurisdictionName" | "jurisdictionSlug" | "jurisdictionStatus">;

/** One line of the officeholder record, read beside the CIA World Factbook's line on the same office. */
export interface OfficeRecord extends Omit<Row, "startDate"> {
  start: ChartDate | null;
  /** The CIA names somebody else, in its Factbook or in a later list of world leaders. */
  contradicted: boolean;
}

const OFFICE_WORDS = { head_of_state: "Head of state", head_of_government: "Head of government" } as const;
const BOTH_OFFICES = "Head of state and government";

/**
 * The officeholder record as the page may repeat it: with the first days of the
 * country's own page, and with a person where the record has a council and the
 * Factbook names who presides over it.
 */
export function officeRecords(rows: readonly Row[], factbook: ReadonlyMap<string, { government: unknown }>, today: string, lists: ReadonlyMap<string, HeadsList>): OfficeRecord[] {
  const contradicted = new Set<string>();
  const over = new Set<string>();
  const postsOf = new Map<string, TopPosts>();
  for (const [id, own] of Map.groupBy(rows, ({ jurisdictionId }) => jurisdictionId)) {
    const posts = topPosts(own.map((row) => ({ ...row, partyName: null, endDate: null, isCurrent: true })), factbook.get(id)?.government, today, lists.get(own[0].jurisdictionSlug) ?? null);
    postsOf.set(id, posts);
    for (const post of Object.keys(posts) as TopPost[]) if (namedByCia(posts[post])) contradicted.add(`${id} ${post}`);
    for (const { type } of lapsedPosts(posts, factbook.get(id)?.government, today)) over.add(`${id} ${type}`);
  }
  const given = [...Map.groupBy(rows, ({ jurisdictionId }) => jurisdictionId)].flatMap(([id, own]) => underGivenNames(own, postsOf.get(id)!, { councils: true }));
  // Somebody whose term is over holds no office, and nobody on record followed.
  return given.filter(({ jurisdictionId, officeType }) => !over.has(`${jurisdictionId} ${officeType}`)).map(({ startDate, ...row }) => {
    const { since } = startInPost(postsOf.get(row.jurisdictionId)?.[row.officeType] ?? null, { personName: row.personName, startDate });
    return {
      ...row,
      officeName: officeTitle(row.officeName, row.officeType),
      start: since?.length === 4 ? Number(since) : since,
      contradicted: contradicted.has(`${row.jurisdictionId} ${row.officeType}`),
    };
  });
}

const headsOf = <R extends OfficeRecord>(rows: readonly R[], office: Row["officeType"]) => rows.filter(({ officeType, jurisdictionStatus }) => officeType === office && jurisdictionStatus === "sovereign_state");

export interface NewInOffice {
  id: string;
  name: string;
  office: string;
  country: { id: string; name: string; slug: string };
  start: ChartDate;
}

/** The latest to take one of the two top offices, newest first. One person in both is one entry. */
export function newInOffice(rows: readonly OfficeRecord[], { today, count }: { today: string; count: number }): NewInOffice[] {
  const seen = new Map<string, NewInOffice>();
  for (const row of TOP_POSTS.flatMap((type) => headsOf(rows, type))) {
    const { start } = row;
    if (start === null || String(start) > today || row.contradicted) continue;
    const key = `${row.jurisdictionId}-${row.personId}`;
    const known = seen.get(key);
    seen.set(key, {
      id: key,
      name: row.personName,
      office: known ? BOTH_OFFICES : OFFICE_WORDS[row.officeType],
      country: { id: row.jurisdictionId, name: row.jurisdictionName, slug: row.jurisdictionSlug },
      start: known && String(known.start) > String(start) ? known.start : start,
    });
  }
  return [...seen.values()].sort((a, b) => String(b.start).localeCompare(String(a.start)) || a.country.name.localeCompare(b.country.name, "en")).slice(0, count);
}

export interface TopOffice {
  role: string;
  name: string;
  title: string;
  /** As the country's page has it. Of two posts taken on different days, as much of the date as they share. */
  since: ChartDate | null;
}

/** The part of two dates that is the same, by year, month, and day. */
function agreed(dates: readonly ChartDate[]): ChartDate | null {
  if (dates.length === 0) return null;
  const [first, ...rest] = dates.map(String).sort((a, b) => a.length - b.length);
  for (const length of [10, 7, 4]) {
    if (rest.every((date) => date.slice(0, length) === first.slice(0, length))) return first.slice(0, length);
  }
  return null;
}

/** "President of the People's Republic of China" is "President" beside the name of the country. */
function titleOf(office: string, country: string): string {
  const place = country.replace(/^The /, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const title = office.replace(new RegExp(` of (?:the )?(?:[\\w’' ]*(?:Republic|Kingdom|State|Union) of )?(?:the )?${place}$`, "i"), "");
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** Who holds the two top offices of one country: two entries, or one for somebody who holds both. */
export function topOffices(rows: readonly OfficeRecord[], jurisdictionId: string): TopOffice[] {
  const own = rows.filter((row) => row.jurisdictionId === jurisdictionId && !row.contradicted);
  const people = [...Map.groupBy(TOP_POSTS.flatMap((type) => headsOf(own, type)), ({ personId }) => personId).values()];
  return people.map((held) => ({
    role: held.length > 1 ? BOTH_OFFICES : OFFICE_WORDS[held[0].officeType],
    name: held[0].personName,
    title: titleOf(held[0].officeName, held[0].jurisdictionName),
    since: held.some(({ start }) => start === null) ? null : agreed(held.map(({ start }) => start!)),
  }));
}
