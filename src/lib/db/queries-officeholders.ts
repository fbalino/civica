import { readOfficeholders, type Officeholders } from "@/lib/country/officeholders";
import type { LeaderRow } from "@/lib/country/leaders";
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
    bodies,
    compositions,
    offices: offices.map((office) => ({ ...office, name: titleOf(office.name, office.officeType) })),
    terms: given,
    heldOffices: new Set(currentTerms.map(({ term }) => term.officeId)),
    remarks,
  };
}
