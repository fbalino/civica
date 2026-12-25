/**
 * The outline of a constitution, read from its text.
 *
 * The stored text is a flat run of sections. A section can start with a part
 * heading (`<h2>`), a heading inside a part (`<h3>`), or the heading of one
 * article (`<h4>`); most hold only text. The tags carry the level, so the
 * outline follows them and never guesses it from the words.
 *
 * Many texts number their chapters and give them no title. An outline of
 * "Chapter I, Chapter II" says nothing, so every entry also gets the articles
 * it covers and, where the text has no title, the topics the Constitute
 * Project assigns to it. Nothing here invents a title.
 *
 * Pure, so the server and the tests read it the same way.
 */
import { getTopicTaxonomy } from "@/lib/constitute/topics";
import type { ConstitutionArticle } from "@/lib/db/queries-constitution";
import { constitutionSectionDomId } from "./section-id";

/** How a section stands on the page. */
export type SectionKind =
  /** Opens a part of the text. */
  | "part"
  /** A heading inside a part. */
  | "heading"
  /** Opens with only a number, such as "Article 12", which hangs beside its text. */
  | "number"
  | "text";

/** A section with its place on the page. */
export interface RenderableSection extends ConstitutionArticle {
  /** Stable DOM id for anchors, search results and citations. */
  domId: string;
  kind: SectionKind;
}

/** One numbered article. */
export interface OutlineArticle {
  id: string;
  /** "12", "5A", "IV". */
  number: string;
  title: string | null;
}

export interface OutlineEntry {
  /** DOM id of the section that opens it. */
  id: string;
  /** "Chapter III", or null when the heading is only a title. */
  number: string | null;
  /** "Rights and Duties of the People", or null when the text gives none. */
  title: string | null;
  /** "Articles 5 to 17", the numbered articles it holds. */
  span: string | null;
  /** What Constitute says it is about, as topic or category keys. Only where there is no title. */
  topics: string[];
  articles: OutlineArticle[];
  entries: OutlineEntry[];
}

export interface ConstitutionOutline {
  sections: RenderableSection[];
  entries: OutlineEntry[];
  /** Numbered articles in the whole text. */
  articleCount: number;
  /** Everything counted is called an article. False where sections or amendments are in the count. */
  onlyArticles: boolean;
}

const NUMERAL = String.raw`(?:\d+|[IVXLCDM]+)(?:[\s.-]?(?:[A-Z]|bis|ter|quater|quinquies)\b|-\d+\b)?`;
const WORD_NUMERAL = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen";
/** "Article 12", "Art. 5", "ARTICLE 6.", "Section 3", "19", "Art 1º". */
const BARE_NUMBER = new RegExp(String.raw`^(?:(article|art|section|sec|amendment)\.?\s+)?(${NUMERAL})\s*[º°]?\s*[.:]?$`, "i");
/** "Chapter III. The Diet", "SECTION I The Nation", "Title One - Rights". */
const NAMED_NUMBER = new RegExp(
  String.raw`^((title|chapter|part|section|schedule|division|book|article|art|amendment)\.?\s+(${NUMERAL}|${WORD_NUMERAL}|[a-z])\b)\s*[.:,–—-]*\s*(.*)$`,
  "i",
);
/** "12. Freedom and security", "IV. The Bundesrat", "A. General Provisions". Case matters: "I" is a number, "i" is not. */
const LEADING_NUMBER = /^(\d+[A-Z]*|[IVXLCDM]+[a-z]?|[A-Z])\.\s+(.+)$/;
/** "IV", and the run "II-VIII" that a repealed stretch is printed as. */
const ROMAN = /^[IVXLCDM]+(?:-[IVXLCDM]+)?$/;

const PLURAL: Readonly<Record<string, string>> = { article: "Articles", art: "Articles", section: "Sections", sec: "Sections", amendment: "Amendments" };

/** The sanitizer leaves only these four escaped. */
const ESCAPED: Readonly<Record<string, string>> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&amp;": "&" };
const textOf = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:lt|gt|quot|amp);/g, (entity) => ESCAPED[entity])
    .replace(/\s+/g, " ")
    .trim();

interface Opening {
  level: 2 | 3 | 4;
  text: string;
}

function openingOf(html: string): Opening | null {
  const match = /^\s*<h([1-6])>([\s\S]*?)<\/h\1>/.exec(html);
  if (!match) return null;
  const text = textOf(match[2]);
  const level = Math.min(4, Math.max(2, Number(match[1]))) as Opening["level"];
  return text ? { level, text } : null;
}

const SMALL_WORD = /^(?:a|an|and|as|at|by|for|from|in|of|on|or|the|to|with)$/;

/** A title for the outline: no trailing stop, no editor's brackets, and no words in capitals. The text itself is left alone. */
function readable(title: string): string | null {
  const bare = title.replace(/^\[(.*)\]$/, "$1").replace(/[\s.:]+$/, "");
  const count = (letters: RegExp) => bare.match(letters)?.length ?? 0;
  // "BRICS" in a title stays; a title set in capitals does not.
  if (!/\p{Lu}{4}/u.test(bare) || count(/\p{Lu}/gu) < 2 * count(/\p{Ll}/gu)) return bare || null;
  return bare
    .split(" ")
    .map((word, i) => {
      if (ROMAN.test(word) || /\p{Ll}/u.test(word)) return word;
      const low = word.toLocaleLowerCase("en");
      return i > 0 && SMALL_WORD.test(low) ? low : low.replace(/(^|[-"“(/])(\p{L})/gu, (_, before: string, first: string) => before + first.toLocaleUpperCase("en"));
    })
    .join(" ");
}

interface Heading {
  number: string | null;
  title: string | null;
  /** The number and what is counted, when the heading opens one article. */
  article: { noun: string | null; number: string } | null;
}

const IN_WORDS = new RegExp(`^(?:${WORD_NUMERAL})$`, "i");
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const ARTICLE_NOUN = /^(?:article|art|amendment)$/i;

/** "Chapter III. The Diet" as its number and its title. */
export function readHeading(text: string): Heading {
  const named = NAMED_NUMBER.exec(text);
  if (named) {
    const [, , noun, numeral, title] = named;
    const word = noun.toLowerCase();
    return {
      number: `${capital(word)}${word === "art" ? "." : ""} ${IN_WORDS.test(numeral) ? capital(numeral.toLowerCase()) : numeral}`,
      title: readable(title),
      article: ARTICLE_NOUN.test(noun) ? { noun: word, number: numeral } : null,
    };
  }
  const led = LEADING_NUMBER.exec(text);
  if (led) return { number: led[1], title: readable(led[2]), article: /^\d/.test(led[1]) ? { noun: null, number: led[1] } : null };
  if (ROMAN.test(text.replace(/\.$/, ""))) return { number: text.replace(/\.$/, ""), title: null, article: null };
  return { number: null, title: readable(text), article: null };
}

interface Building extends Omit<OutlineEntry, "entries" | "span" | "topics"> {
  entries: Building[];
  noun: string | null;
  /** Every article in it, those of its own entries included, in the order of the text. */
  numbers: string[];
  seen: Map<string, number>;
}

const PREAMBLE = "Preamble";

/** Numbering that starts again inside, as in Sweden's four laws, has no first and last. */
function spanOf({ numbers, noun }: Building): string | null {
  if (numbers.length === 0) return null;
  const values = numbers.map((number) => Number.parseInt(number, 10));
  if (values.some((value, i) => i > 0 && value < values[i - 1])) return null;
  const [first, last] = [numbers[0], numbers[numbers.length - 1]];
  const counted = noun === null ? null : PLURAL[noun];
  if (numbers.length === 1) return counted ? `${counted.slice(0, -1)} ${first}` : first;
  return `${counted ? `${counted} ` : ""}${first} ${numbers.length === 2 ? "and" : "to"} ${last}`;
}

const CATEGORY_OF = new Map(getTopicTaxonomy().leaves.map(({ key, categoryKey }) => [key, categoryKey]));
/** A chapter about a few things is named by them, a longer one by the branch of the taxonomy most of them are in. */
const FEW_TOPICS = 3;

function subjectOf(seen: ReadonlyMap<string, number>): string[] {
  if (seen.size <= FEW_TOPICS) return [...seen.keys()].slice(0, 2);
  const categories = new Map<string, number>();
  for (const [topic, times] of seen) {
    const category = CATEGORY_OF.get(topic);
    if (category) categories.set(category, (categories.get(category) ?? 0) + times);
  }
  const [most] = [...categories].sort((a, b) => b[1] - a[1]);
  return most ? [most[0]] : [];
}

function finish(entry: Building): OutlineEntry {
  const { id, number, title, articles, entries, seen } = entry;
  return { id, number, title, span: spanOf(entry), topics: title === null ? subjectOf(seen) : [], articles, entries: entries.map(finish) };
}

/** Section numbers printed only as list markers, as in Denmark: "28", then "29" as a heading of its own. */
function markedNumbers(html: string): string[] {
  const numbers: string[] = [];
  for (const [, marker] of html.matchAll(/<li data-marker="(\d+)">/g)) {
    if (numbers.length === 0 || Number(marker) === Number(numbers[numbers.length - 1]) + 1) numbers.push(marker);
  }
  return numbers;
}

export function buildConstitutionOutline(articles: readonly ConstitutionArticle[]): ConstitutionOutline {
  const sections: RenderableSection[] = [];
  const roots: Building[] = [];
  let part: Building | null = null;
  let entry: Building | null = null;
  let articleCount = 0;
  let onlyArticles = true;

  const open = (id: string, heading: Heading): Building => ({ id, number: heading.number, title: heading.title, articles: [], entries: [], noun: null, numbers: [], seen: new Map() });
  /** Counts one article in everything that holds it. */
  const count = (noun: string | null, number: string, ...holders: (Building | null)[]) => {
    articleCount += 1;
    if (noun !== "article" && noun !== "art") onlyArticles = false;
    for (const holder of holders) {
      if (!holder) continue;
      holder.noun ??= noun;
      holder.numbers.push(number);
    }
  };

  /** Where an entry's own heading stands in the text. */
  const openedAt = new Map<Building, number>();

  articles.forEach((article, index) => {
    const domId = constitutionSectionDomId(article.sectionId, index);
    const opening = openingOf(article.html);
    let kind: SectionKind = "text";

    if (opening?.level === 2) {
      kind = "part";
      part = open(domId, readHeading(opening.text));
      entry = null;
      roots.push(part);
      if (part.title === null) {
        for (const number of markedNumbers(article.html)) {
          part.articles.push({ id: domId, number, title: null });
          count(null, number, part);
        }
      }
    } else if (opening?.level === 3) {
      const bare = BARE_NUMBER.exec(opening.text);
      // A preamble has no chapters: what follows it stands beside it.
      if (part?.title === PREAMBLE) part = null;
      const holder: Building | null = part;
      kind = bare ? "number" : "heading";
      if (bare && holder) {
        entry = null;
        holder.articles.push({ id: domId, number: bare[2], title: null });
        count(bare[1]?.toLowerCase() ?? null, bare[2], holder);
      } else {
        const heading = readHeading(opening.text);
        entry = open(domId, heading);
        (holder?.entries ?? roots).push(entry);
        openedAt.set(entry, index);
        if (heading.article) count(heading.article.noun, heading.article.number, holder);
      }
    } else if (opening) {
      const bare = BARE_NUMBER.exec(opening.text);
      const { title, article: numbered } = bare ? { title: null, article: { noun: bare[1]?.toLowerCase() ?? null, number: bare[2] } } : readHeading(opening.text);
      kind = bare ? "number" : "heading";
      if (numbered) {
        (entry ?? part)?.articles.push({ id: domId, number: numbered.number, title });
        count(numbered.noun, numbered.number, entry, part);
      }
    }
    for (const topic of article.topics) {
      for (const holder of [part, entry]) holder?.seen.set(topic, (holder.seen.get(topic) ?? 0) + 1);
    }
    sections.push({ ...article, domId, kind });
  });

  // "Article I" over seven numbered sections is a heading, not a number beside a text.
  for (const [opened, index] of openedAt) if (opened.articles.length > 0) sections[index].kind = "heading";

  return { sections, entries: roots.map(finish), articleCount, onlyArticles };
}

/** Ids of every heading in the outline, in the order of the text. */
export function outlineIds(entries: readonly OutlineEntry[]): string[] {
  return entries.flatMap(({ id, entries: inner }) => [id, ...outlineIds(inner)]);
}

/** Where each topic is treated: its key, and the sections that carry it, in the order of the text. */
export function topicPlaces(sections: readonly RenderableSection[]): Map<string, string[]> {
  const places = new Map<string, string[]>();
  for (const { topics, domId } of sections) {
    for (const topic of new Set(topics)) places.set(topic, [...(places.get(topic) ?? []), domId]);
  }
  return places;
}
