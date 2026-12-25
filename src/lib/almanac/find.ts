/** One thing a reader can look for, and where it stands. */
export interface FactPlace {
  subject: string;
  /** Its place inside the subject, from 0 to 1. */
  at: number;
  /** What it is called. */
  name: string;
  /** Everything else it can be found by. */
  text: string;
  heading: boolean;
}

/** Accents and case do not matter to a reader who is looking for something. */
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const startsWord = (text: string, term: string) => text.startsWith(term) || text.includes(` ${term}`);

/**
 * The places that hold the words, the likeliest first: a fact of that name,
 * then a heading, then a name that contains it, then a value.
 */
export function findFacts<Place extends FactPlace>(places: readonly Place[], words: string): Place[] {
  const term = plain(words.trim());
  if (term.length < 2) return [];
  return places
    .flatMap((place, order) => {
      const name = plain(place.name);
      const rank = startsWord(name, term) ? (place.heading ? 1 : 0) : place.heading ? null : name.includes(term) ? 2 : plain(place.text).includes(term) ? 3 : null;
      return rank === null ? [] : [{ place, rank, order }];
    })
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(({ place }) => place);
}
