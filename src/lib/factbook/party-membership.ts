/**
 * Which of a person's memberships in Wikidata is the party of today. Wikidata
 * keeps every party somebody ever joined, often without a date or an end, so
 * the first one found can be of thirty years ago.
 */
export interface PartyMembership {
  party: string;
  /** The editors marked this statement as the one to use. */
  preferred?: boolean;
  /** "2013-10-11", or as much of it as is known. */
  from?: string;
  /** The day it ended, or "unknown" where only that it did is known. */
  until?: string;
  /** The day the party itself came to an end. */
  partyEnded?: string;
}

const LAST_DAY = "9999-12-31";

/**
 * The one party a person is in on a day, or null where the record does not
 * say. A preferred statement stands before the others, and then the one that
 * began last. Of several without a date nobody can tell the present one, unless
 * a single one of those parties holds seats in the parliament of the country.
 */
export function currentParty(memberships: readonly PartyMembership[], today: string, hasSeats: (party: string) => boolean = () => false): string | null {
  const open = memberships.filter(({ until, partyEnded }) => until === undefined && (partyEnded ?? LAST_DAY) > today);
  const preferred = open.filter((membership) => membership.preferred);
  const candidates = preferred.length > 0 ? preferred : open;
  const names = (some: readonly PartyMembership[]) => [...new Set(some.map(({ party }) => party))];
  const only = (some: readonly PartyMembership[]) => (names(some).length === 1 ? some[0].party : null);
  const latest = candidates.reduce((last, { from = "" }) => (from > last ? from : last), "");
  return only(candidates) ?? (latest ? only(candidates.filter(({ from }) => from === latest)) : only(candidates.filter(({ party }) => hasSeats(party))));
}
