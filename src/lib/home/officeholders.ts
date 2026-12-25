import type { ChartDate } from "@/lib/charts/dates";
import type { LeaderDirectoryRow } from "@/lib/leaders/directory";

type Row = Pick<LeaderDirectoryRow, "personId" | "personName" | "officeName" | "officeType" | "startDate" | "jurisdictionId" | "jurisdictionName" | "jurisdictionSlug" | "jurisdictionStatus">;

const OFFICE_WORDS = { head_of_state: "Head of state", head_of_government: "Head of government" } as const;
const BOTH_OFFICES = "Head of state and government";

const headsOf = <R extends Row>(rows: readonly R[], office: Row["officeType"]) => rows.filter(({ officeType, jurisdictionStatus }) => officeType === office && jurisdictionStatus === "sovereign_state");

/** "President of Ghana", "president": a president of the country, and not of a council or a senate. */
const isPresident = (office: string) => /^president\b(?! of (?:the )?(?:government|council|senate|pontifical|council of ministers)\b)/i.test(office.trim());

/** The offices of the record that name two different presidents of one country, so one of them has left. */
function twoPresidents(rows: readonly Row[]): Set<string> {
  const states = new Map(headsOf(rows, "head_of_state").map((row) => [row.jurisdictionId, row]));
  return new Set(
    headsOf(rows, "head_of_government").flatMap((head) => {
      const state = states.get(head.jurisdictionId);
      return state && state.personId !== head.personId && isPresident(state.officeName) && /^president\b/i.test(head.officeName) && (isPresident(head.officeName) || /\bsenate\b/i.test(head.officeName)) ? [head.jurisdictionId] : [];
    }),
  );
}

export interface GovernmentStart {
  id: string;
  name: string;
  office: string;
  place: string;
  start: ChartDate | null;
}

/**
 * Heads of government of sovereign states with the day they took office. A
 * country whose record contradicts itself, with one president as head of state
 * and another as head of government, is named and left out.
 */
export function governmentStarts(rows: readonly Row[]): { people: GovernmentStart[]; leftOut: string[] } {
  const contradicted = twoPresidents(rows);
  const heads = headsOf(rows, "head_of_government");
  return {
    people: heads
      .filter(({ jurisdictionId }) => !contradicted.has(jurisdictionId))
      // Printed on every mark, reading, and row, so it is short.
      .map(({ personName, officeName, jurisdictionName, startDate }, i) => ({
        id: `g${i}`,
        name: personName,
        office: officeName.charAt(0).toUpperCase() + officeName.slice(1),
        place: jurisdictionName,
        start: startDate?.slice(0, 10) ?? null,
      })),
    leftOut: heads.filter(({ jurisdictionId }) => contradicted.has(jurisdictionId)).map(({ jurisdictionName }) => jurisdictionName).sort(),
  };
}

export interface NewInOffice {
  id: string;
  name: string;
  office: string;
  country: { id: string; name: string; slug: string };
  start: string;
}

/** The latest to take one of the two top offices, newest first. One person in both is one entry. */
export function newInOffice(rows: readonly Row[], { today, count }: { today: string; count: number }): NewInOffice[] {
  const seen = new Map<string, NewInOffice>();
  for (const row of [...headsOf(rows, "head_of_state"), ...headsOf(rows, "head_of_government")]) {
    const start = row.startDate?.slice(0, 10);
    if (!start || start > today) continue;
    const key = `${row.jurisdictionId}-${row.personId}`;
    const known = seen.get(key);
    seen.set(key, {
      id: key,
      name: row.personName,
      office: known ? BOTH_OFFICES : OFFICE_WORDS[row.officeType],
      country: { id: row.jurisdictionId, name: row.jurisdictionName, slug: row.jurisdictionSlug },
      start: known && known.start > start ? known.start : start,
    });
  }
  return [...seen.values()].sort((a, b) => b.start.localeCompare(a.start) || a.country.name.localeCompare(b.country.name, "en")).slice(0, count);
}

export interface TopOffice {
  role: string;
  name: string;
  title: string;
  /** As exactly as every record of the same person agrees. */
  since: ChartDate | null;
}

/** The part of two dates that is the same, by year, month, and day. */
function agreed(dates: readonly string[]): ChartDate | null {
  if (dates.length === 0) return null;
  const [first, ...rest] = dates.map((date) => date.slice(0, 10));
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
export function topOffices(rows: readonly Row[], jurisdictionId: string): TopOffice[] {
  const own = rows.filter((row) => row.jurisdictionId === jurisdictionId);
  const people = [...Map.groupBy([...headsOf(own, "head_of_state"), ...headsOf(own, "head_of_government")], ({ personId }) => personId).values()];
  return people.map((held) => ({
    role: held.length > 1 ? BOTH_OFFICES : OFFICE_WORDS[held[0].officeType],
    name: held[0].personName,
    title: titleOf(held[0].officeName, held[0].jurisdictionName),
    since: held.some(({ startDate }) => !startDate) ? null : agreed(held.map(({ startDate }) => startDate!)),
  }));
}
