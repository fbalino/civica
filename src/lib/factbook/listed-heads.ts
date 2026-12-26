/**
 * The heads of state and of government as the CIA's World Leaders directory
 * lists them, with the day printed on the list.
 *
 * The roster importer leaves these rows out of offices and terms, which the
 * Wikidata record owns. They are kept beside it as one sourced statement for
 * each country, in the words of the page, so a page can tell when a list newer
 * than the archived Factbook names somebody else.
 */
export const LISTED_HEADS_PREDICATE = "listed_heads";

export interface ListedHead {
  /** "Prime Min.", as printed. */
  title: string;
  /** "Ana SAMPLE", as printed. */
  name: string;
}

export interface HeadsList {
  /** The list's own "Last Updated" day. */
  listedOn: string;
  /** The day Civica read it. */
  readOn: string;
  heads: readonly ListedHead[];
}

/** What a title says of its holder, whichever source prints it. */
export type HeadKind = "president" | "premier" | "crown";

/** "Acting President", "Fed. Pres.": what can stand before the post itself. */
const BEFORE = "(?:(?:acting|caretaker|interim|transitional|transition|federal|fed\\.)\\s+)*";
/** What can stand after it. "Pres., Senate" and "Prime Minister's Chief of Staff" are other posts. */
const AFTER = "(?=$|\\s*&|\\s*\\((?:acting|interim)\\)|\\s+and\\b|\\s+of the republic\\b|,\\s*(?:swiss confederation|interim|acting|transitional|min|prime|head|and)\\b)";
const KINDS: readonly (readonly [HeadKind, RegExp])[] = [
  ["premier", new RegExp(`^${BEFORE}(?:(?:prime min(?:\\.|ister)|premier)(?=,)|(?:prime min(?:\\.|ister)|premier|chancellor|taoiseach|head of (?:govt\\.?|government)|pres(?:\\.|ident) of the government)${AFTER}|(?:pres(?:\\.|ident)|chmn\\.|chair(?:man|person)?)(?:,| of the) (?:council|cabinet) of ministers\\b)`, "i")],
  ["president", new RegExp(`^${BEFORE}pres(?:\\.|ident)${AFTER}`, "i")],
  ["crown", new RegExp(`^${BEFORE}(?:king|queen|monarch|emperor|empress|sultan|emir|amir|sheikh|grand du(?:ke|chess)|(?:sovereign |ruling )?prince(?:ss)?|pope|supreme pontiff|yang di-?pertuan agong)${AFTER}`, "i")],
];

export const headKind = (title: string): HeadKind | null => KINDS.find(([, pattern]) => pattern.test(title.trim()))?.[0] ?? null;

/** The rows of a list that name a head of state or of government. A post it calls vacant has no name and is left out. */
export const headRows = (positions: readonly { title: string; rawName: string | null }[]): ListedHead[] =>
  positions.flatMap(({ title, rawName }) => (rawName && headKind(title) ? [{ title, name: rawName }] : []));

const isRow = (row: unknown): row is ListedHead => typeof row === "object" && row !== null && typeof (row as ListedHead).title === "string" && typeof (row as ListedHead).name === "string";

/** The heads as the stored statement holds them. The day of the list is the roster's own statement on the same body. */
export const writeHeads = (heads: readonly ListedHead[]): string => JSON.stringify(heads.map(({ title, name }) => ({ title, name })));

/** The heads of a stored statement. Null for anything of another shape. */
export function readHeads(value: string | null): ListedHead[] | null {
  try {
    const heads: unknown = JSON.parse(value ?? "null");
    return Array.isArray(heads) && heads.every(isRow) ? heads : null;
  } catch {
    return null;
  }
}
