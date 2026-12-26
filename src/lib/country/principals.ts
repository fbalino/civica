import type { getGovernmentStructure, getLeaderTimeline } from "@/lib/db/queries-government";
import { isCiaRosterOfficeType, isUnlistedRosterOffice, publishedTermStartDate } from "@/lib/factbook/cabinet-roster";
import { buildOtherOfficeBranches, OFFICE_RANK, type OfficeStint, type PersonGroup, type PersonMedia } from "@/lib/factbook/leader-branches";
import { titleCaseTitle } from "@/lib/text/title-case";
import { highestOf, isOvertaken, officeTitle, roleInWords, rosterName, sameName, samePerson, sharedTitle } from "./leaders";
import { joinWords } from "@/lib/charts/words";
import { resultInWords } from "./party-on-record";
import { alsoInWords, isRefuted, lapsedPosts, POST_WORDS, startInPost, type TopPost, type TopPosts } from "./top-posts";

type OfficeRow = Awaited<ReturnType<typeof getLeaderTimeline>>[number];

/** Somebody in one or both of the two highest posts. */
export interface Principal {
  name: string;
  /** "Prime Minister", or "Head of state and government" for one person in both. */
  office: string;
  both: boolean;
  /** Who names this person for which post, where the sources differ. */
  named?: { by: "wikidata" | "cia"; as: string };
  party: string | null;
  /** Where no party is given as their own: the one of a dated result, in the Factbook's words. */
  result?: string;
  /** The first day in office, as exactly as it is known. */
  since: string | null;
  /** The Factbook's other first day for the same person, in a sentence. */
  also?: string;
  media: PersonMedia;
}

/** Posts of one kind that are neither of the two highest nor in the cabinet: a central bank, a court. */
export interface OtherPosts {
  label: string;
  people: { name: string; role: string }[];
}

const TOP: readonly TopPost[] = ["head_of_state", "head_of_government"];
const isTop = (type: string): type is TopPost => (TOP as readonly string[]).includes(type);

/**
 * The people in the two highest posts with their portraits, and everybody on
 * record outside the cabinet. The posts are read by the rule every page
 * shares, so a face never stands beside another name than the answer at the
 * top of the page.
 *
 * Wikidata has nearly all of these with the day they started, a portrait and a
 * birthdate for most, and a party for a few. The roster behind the other posts
 * gives no appointment date (DAT-037): the day it was read is never shown as
 * time in office. No record holds the day a term ended.
 */
export function principalsOf({ rows, posts, government, rosterDay, today }: {
  rows: readonly OfficeRow[];
  posts: TopPosts;
  /** The Factbook's section on the government. */
  government: unknown;
  rosterDay: string | null;
  today: string;
}): { principals: Principal[]; others: OtherPosts[] } {
  const highest = highestOf(Object.values(posts));
  // Whom only the CIA names: Wikidata has nobody in the post, a council as a whole, or somebody else.
  const printed = TOP.flatMap((type) => {
    const post = posts[type];
    const holder = post && (post.source !== "wikidata" ? post.holder : post.other?.holder);
    if (!holder) return [];
    // One person under two spellings has one card, in the record's. Who holds this same post by the record is somebody else, and a son's name holds his father's.
    const known = rows.find(({ isCurrent, officeType, personName }) => isCurrent && isTop(officeType) && officeType !== type && sameName(personName, holder.person) && samePerson({ person: personName, since: null }, { person: holder.person, since: null }))?.personName;
    return [{ type, holder: { ...holder, person: known ?? holder.person }, body: post.body }];
  });
  const over = lapsedPosts(posts, government, today).map(({ type }) => type);
  const isGone = (row: OfficeRow) =>
    (row.officeType === "head_of_government" && posts.head_of_state?.outdated !== undefined) ||
    printed.some(({ type, body }) => type === row.officeType && body === row.personName) ||
    (isTop(row.officeType) && isRefuted(posts[row.officeType], row.personName)) ||
    isOvertaken(row, highest, rosterDay);
  const people = byPerson([
    ...printed.map(({ type, holder }): OfficeRow => ({ personName: holder.person, officeName: holder.post, officeType: type, partyName: null, partyColor: null, startDate: holder.since, endDate: null, isCurrent: true, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null })),
    ...rows.filter((row) => row.isCurrent && !isGone(row)),
  ].map((row) => readTop(row, posts)));
  const rank = ({ officeType }: OfficeStint) => OFFICE_RANK[officeType] ?? 99;
  const principals = people
    .flatMap(({ personName, stints, media }) => {
      const offices = stints.filter(({ officeType }) => isTop(officeType) && !over.includes(officeType)).sort((a, b) => rank(a) - rank(b));
      return offices.length > 0 ? [{ personName, offices, media }] : [];
    })
    .sort((a, b) => rank(a.offices[0]) - rank(b.offices[0]))
    .map(({ personName, offices, media }): Principal => {
      const [disputed, settled] = [true, false].map((isDisputed) => offices.filter(({ officeType }) => Boolean(posts[officeType as TopPost]?.other) === isDisputed));
      const shown = settled.length > 0 ? settled : disputed;
      const since = shown.flatMap(({ startDate }) => (startDate ? [startDate.slice(0, 10)] : [])).sort()[0] ?? null;
      const also = shown.flatMap(({ officeType, startDate }) => (startDate?.slice(0, 10) === since ? (posts[officeType as TopPost]?.also ?? []) : []))[0];
      const party = shown.find(({ partyName }) => partyName)?.partyName ?? null;
      const result = party ? null : resultInWords({ personName, partyName: null, officeType: shown[0].officeType, startDate: since, isCurrent: true }, government);
      return {
        name: personName,
        // The CIA's own title for a post stands. A stored one may name no office at all.
        office: shown.length > 1 ? "Head of state and government" : titleCaseTitle(printed.some(({ holder }) => holder.person === personName) ? shown[0].officeName : officeTitle(shown[0].officeName, shown[0].officeType)),
        both: shown.length > 1,
        ...(disputed.length > 0 ? { named: { by: printed.some(({ type, holder }) => type === disputed[0].officeType && holder.person === personName) ? "cia" : "wikidata", as: joinWords(disputed.map(({ officeType }) => POST_WORDS[officeType as TopPost])) } } : null),
        party,
        ...(result ? { result } : null),
        since,
        ...(also ? { also: alsoInWords(also) } : null),
        media,
      };
    });
  const others = buildOtherOfficeBranches(people)
    .filter(({ type }) => type !== "deputy_head" && type !== "cabinet")
    .map(({ label, rows: held }) => ({ label, people: held.map(({ name, stint }) => ({ name: rosterName(name), role: [roleInWords(stint.officeName), stint.partyName].filter(Boolean).join(", ") })) }));
  return { principals, others };
}

/**
 * What the list of posts says beyond its names: the ones nobody is on record
 * in, and whether some are older records that cite nothing. A title the latest
 * roster no longer prints is history, not a vacancy.
 */
export function gapsInPosts({ offices, currentTerms }: Pick<Awaited<ReturnType<typeof getGovernmentStructure>>, "offices" | "currentTerms">): { vacant: string[]; isUnsourced: boolean } {
  const held = new Set(currentTerms.map(({ term }) => term.officeId));
  return {
    vacant: [...new Set(offices.filter((office) => !isTop(office.officeType) && !held.has(office.id) && !isUnlistedRosterOffice(office, false)).map(({ name }) => roleInWords(name)))],
    isUnsourced: offices.some(({ id, officeType, displayOrder }) => isCiaRosterOfficeType(officeType) && displayOrder === null && held.has(id)),
  };
}

/** One of the two highest posts with its start and its title as every page reads them. Co-holders share a title, and a stored first of January can mean a year. */
function readTop(row: OfficeRow, posts: TopPosts): OfficeRow {
  const post = isTop(row.officeType) ? posts[row.officeType] : null;
  if (!post) return row;
  return { ...row, startDate: startInPost(post, row).since, officeName: post.each ? sharedTitle(row.officeName) : row.officeName };
}

/** A later row of the same person may carry the portrait or the birthday the first did not. */
function byPerson(rows: readonly OfficeRow[]): PersonGroup[] {
  return [...Map.groupBy(rows, ({ personName }) => personName)].map(([personName, own]) => ({
    personName,
    isCurrent: true,
    media: {
      photoUrl: own.find(({ photoUrl }) => photoUrl)?.photoUrl ?? null,
      dateOfBirth: own.find(({ dateOfBirth }) => dateOfBirth)?.dateOfBirth ?? null,
      photoLicense: own.find(({ photoLicense }) => photoLicense)?.photoLicense ?? null,
      photoCredit: own.find(({ photoCredit }) => photoCredit)?.photoCredit ?? null,
    },
    stints: own.map(({ officeName, officeType, partyName, partyColor, startDate, endDate }) => ({
      officeName, officeType, partyName, partyColor, isCurrent: true,
      // Roster offices are undated listings.
      startDate: publishedTermStartDate(officeType, startDate),
      endDate: publishedTermStartDate(officeType, endDate),
    })),
  }));
}
