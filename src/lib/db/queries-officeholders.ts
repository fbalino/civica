import { readOfficeholders, type Officeholders } from "@/lib/country/officeholders";
import type { LeaderRow } from "@/lib/country/leaders";
import { inPostOrder, postPlace } from "@/lib/country/post-order";
import { isRefuted } from "@/lib/country/top-posts";
import { calendarDate } from "@/lib/elections/date-status";
import { getCabinetRosterProvenance } from "@/lib/factbook/cabinet-roster-provenance";
import { getHeadsLists } from "@/lib/factbook/heads-lists";
import { getFactbookGovernment } from "./queries-factbook-government";
import { getGovernmentHierarchy, getLeaderTimeline } from "./queries-government";

type Place = { id: string; slug: string };

/**
 * Stored officeholders for a file, by the reading of the country's own page.
 * Every route that names somebody in office goes through here.
 */
async function readFor<R extends LeaderRow>({ id, slug }: Place, stored: Promise<readonly R[]>): Promise<Officeholders<R>> {
  const [rows, government, lists, roster] = await Promise.all([stored, getFactbookGovernment(id), getHeadsLists([slug]), getCabinetRosterProvenance({ jurisdictionId: id })]);
  return readOfficeholders({ rows, government, list: lists.get(slug) ?? null, rosterDay: roster?.rosterUpdated ?? null, today: calendarDate(new Date()) });
}

/** Everybody on record, current and former. */
export const getGivenLeaders = (place: Place) => readFor(place, getLeaderTimeline(place.id));

/** Whether the page of a country withholds a name on record because the CIA has somebody else in that post. */
export async function isNameWithheld(place: Place, personName: string): Promise<boolean> {
  const { posts } = await getGivenLeaders(place);
  return Object.values(posts).some((post) => isRefuted(post, personName));
}

/**
 * The institutions of a country, its offices under the titles the page gives
 * their holders, and the current terms. A term no page prints is left out,
 * and its office then has no holder. `heldOffices` says which had one stored.
 */
export async function getGivenHierarchy(place: Place) {
  const stored = getGovernmentHierarchy(place.id);
  const rows = stored.then(({ offices, currentTerms }) => {
    const officeById = new Map(offices.map((office) => [office.id, office]));
    return currentTerms.map(({ term, person }) => {
      const { name, officeType } = officeById.get(term.officeId)!;
      return { personName: person.name, officeName: name, officeType, partyName: term.partyName, partyColor: term.partyColor, startDate: term.startDate, endDate: term.endDate, isCurrent: true, officeId: term.officeId, person };
    });
  });
  const [{ bodies, offices, compositions, currentTerms }, { given, titleOf, remarks }] = await Promise.all([stored, readFor(place, rows)]);
  return {
    ...inStateFirstOrder(bodies, offices.map((office) => ({ ...office, name: titleOf(office.name, office.officeType) })), given),
    compositions,
    heldOffices: new Set(currentTerms.map(({ term }) => term.officeId)),
    remarks,
  };
}

/** A file lists the two highest posts first, and the body that holds the head of state before the one that holds the head of government. */
export function inStateFirstOrder<B extends { id: string }, O extends { bodyId: string; officeType: string | null }, T extends { officeType: string }>(bodies: readonly B[], offices: readonly O[], terms: readonly T[]) {
  const placeOf = ({ id }: B) => Math.min(postPlace(null), ...offices.filter(({ bodyId }) => bodyId === id).map(({ officeType }) => postPlace(officeType)));
  return {
    bodies: bodies.toSorted((a, b) => placeOf(a) - placeOf(b)),
    offices: inPostOrder(offices, ({ officeType }) => officeType),
    terms: inPostOrder(terms, ({ officeType }) => officeType),
  };
}
