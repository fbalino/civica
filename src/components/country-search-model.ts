/**
 * Pure matching and keyboard-selection rules for `CountrySearchCombobox`,
 * kept outside the client component so they can be tested directly.
 */
export interface CountrySearchMatchable {
  name: string;
  iso2: string | null;
  iso3?: string | null;
  capital?: string | null;
}

export const COUNTRY_SEARCH_RESULT_LIMIT = 8;

/** Lower case, without accents, so "cote" finds Côte d'Ivoire. */
const plain = (text: string | null | undefined) =>
  (text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A later word of the text starts with the query: "guinea" in "Papua New Guinea". */
const startsAWord = (text: string, query: string) =>
  text.split(/[^\p{L}\p{N}]+/u).some((word, i, words) => words.slice(i).join(" ").startsWith(query));

/** How well a country answers a query. Lower is better; null is no match. */
function matchRank(country: CountrySearchMatchable, query: string): number | null {
  const name = plain(country.name);
  if (name === query || name.startsWith(query)) return 0;
  if (startsAWord(name, query)) return 1;
  if ([country.iso2, country.iso3].some((code) => plain(code) === query)) return 2;
  if (startsAWord(plain(country.capital), query)) return 3;
  // From three letters on; "ma" would find a third of the world.
  return query.length > 2 && name.includes(query) ? 4 : null;
}

/**
 * The countries that answer a query, best first: the start of the name, the
 * start of a word in it, an ISO code, the capital, then letters inside the
 * name. Equal answers keep the order of the list. At most 8.
 */
export function filterCountryOptions<T extends CountrySearchMatchable>(
  countries: ReadonlyArray<T>,
  query: string,
): T[] {
  const wanted = plain(query.trim());
  if (!wanted) return [];
  return countries
    .flatMap((country) => {
      const rank = matchRank(country, wanted);
      return rank === null ? [] : [{ country, rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, COUNTRY_SEARCH_RESULT_LIMIT)
    .map(({ country }) => country);
}

/** Pull an index into the valid range of `length` results (0 when empty). */
export function clampSelectedIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(Math.max(index, 0), length - 1);
}

/**
 * Arrow-key movement over `length` results. Never leaves the valid range, so
 * a key pressed while the shared directory is still loading (an empty list)
 * cannot strand the selection at -1 once results arrive.
 */
export function nextSelectedIndex(
  current: number,
  direction: 1 | -1,
  length: number,
): number {
  if (length <= 0) return 0;
  return clampSelectedIndex(Math.min(current, length - 1) + direction, length);
}
