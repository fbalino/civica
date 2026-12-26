import { normalizeGeographicNames } from "@/lib/data/geographic-name-normalization";
import { daysAsHere } from "@/lib/country/dates";
import { humanizeSectionLabel } from "@/lib/data/humanize-label";
import { entryLabel } from "./labels";
import { decodeHtmlEntities } from "@/lib/text/html-entities";
import { slugify } from "@/lib/text/slugify";

/**
 * Reads one stored Factbook section into flat entries. Nothing is dropped: a
 * field with a note beside its text gives two facts, and a field nested inside
 * another keeps both names.
 */

/** One value the Factbook prints. */
export interface Leaf {
  /** Unique on the page, and stable: the same field has the same id everywhere. */
  id: string;
  /** The field's own name as stored; empty when the entry is a single value. */
  field: string;
  text: string;
  /** A remark about the values beside it, counted apart from facts. */
  note: boolean;
  /** Set by `reconcile.ts` when Civica also holds this fact from other publishers. */
  factKey?: string;
}

/** One heading of the Factbook with everything under it. */
export interface Entry {
  id: string;
  /** As stored, in lower case, without the year some headings carry. */
  name: string;
  label: string;
  leaves: Leaf[];
}

const BREAKS = /\s*<(?:br\s*\/?|\/p)>\s*/gi;
const TAGS = /<\/?[a-z][^>]*>/gi;

/** "100% of population (2022 est.) NA" and "0 kWh NA (2016 est.)": a figure, and a leftover that says there is none. */
const NA_AFTER_FIGURE = /^((?:\p{L}+: )?[-−]?\$?\d[^;:\n]*?)\s+NA(\s*\((?:19|20)\d\d[^)]*\))?$/u;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The Factbook writes most dates as "27 October 2024" and a few as "10/27/2024": all as most, so that one rule reads them. */
const dayFirst = (printed: string, month: string, day: string, year: string) =>
  MONTHS[Number(month) - 1] && Number(day) <= 31 ? `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}` : printed;

/**
 * The one place where stored Factbook text becomes display text. The stored
 * sections stay as the CIA wrote them. Paragraphs keep their break, tags go,
 * character references are decoded, and a leading "note:" is said by the row.
 * Dates keep the Factbook's own order here, because the readers of elections
 * and offices parse it; `readSection` turns them as the site writes dates.
 */
export function plainText(raw: string): string {
  return normalizeGeographicNames(decodeHtmlEntities(raw.replace(BREAKS, "\n").replace(TAGS, "")))
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n[\n ]*/g, "\n")
    .replace(/^\s*(?:note(?: ?1)?|description) ?:\s*/i, "")
    // "note 2:" in the middle of a text starts another remark.
    .replace(/[;.]?\s+note ?\d ?:\s*/gi, "\n")
    .replace(/\b((?:19|20)\d\d)-(\d{2}|(?:19|20)\d\d)\b/g, "$1–$2")
    .replace(/(\d)-(?=\d+(?:\.\d+)? (?:years|percent|%))/g, "$1–")
    .replace(/(^|[\s([])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(\p{L})'(\p{L})/gu, "$1’$2")
    .replace(/\b(\d{1,3}) (\d\d) ([NSEW])\b/g, "$1°$2′ $3")
    .replace(/\b(\d{1,2})\/(\d{1,2})\/((?:19|20)\d\d)\b/g, dayFirst)
    .replace(/ -- /g, " – ")
    .replace(/\s+-$/, "")
    .trim()
    .replace(NA_AFTER_FIGURE, "$1$2");
}

function textOf(value: unknown): string | null {
  if (typeof value === "string") return plainText(value);
  if (typeof value === "number") return value.toLocaleString("en-US");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(", ");
  return null;
}

const isNote = (field: string) => /^notes?\b/i.test(field);

/** "arable land: 12.6%" under "agricultural land: arable land" says its name twice. */
function withoutOwnName(field: string, text: string): string {
  const own = field.split(": ").at(-1)?.trim() ?? "";
  return own && text.toLowerCase().startsWith(`${own.toLowerCase()}: `) ? text.slice(own.length + 2) : text;
}

/** Addresses and links keep their first letter: only a whole word is capitalized. */
const capitalized = (text: string) => text.replace(/^\p{Ll}(?=[\p{Ll}’-]*(?:[\s,;(]|$))/u, (letter) => letter.toUpperCase());

function collect(value: unknown, field: string, out: { field: string; text: string }[]): void {
  const text = textOf(value);
  if (text !== null) {
    if (text) out.push({ field, text: withoutOwnName(field, text) });
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    const name = key.trim();
    if (name === "text") collect(child, field, out);
    else collect(child, field && !isNote(name) ? `${field}: ${name}` : name, out);
  }
}

/** `section` is the id its subject has on the page. Existing links are `#section--heading`. */
export function readSection(section: string, data: unknown): Entry[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const taken = new Set<string>();
  const unique = (id: string) => {
    let free = id;
    for (let i = 2; taken.has(free); i += 1) free = `${id}-${i}`;
    taken.add(free);
    return free;
  };
  return Object.entries(data).flatMap(([key, value]): Entry[] => {
    const name = key.trim();
    const found: { field: string; text: string }[] = [];
    collect(value, "", found);
    if (found.length === 0) return [];
    const id = unique(`${section}--${slugify(humanizeSectionLabel(name))}`);
    return [
      {
        id,
        name: name.toLowerCase(),
        label: entryLabel(name),
        leaves: found.map(({ field, text }) => ({
          id: unique(`${id}-${slugify(field) || "value"}`),
          field,
          text: capitalized(daysAsHere(text)),
          note: isNote(field),
        })),
      },
    ];
  });
}

export const factCount = (leaves: readonly Leaf[]) => leaves.filter(({ note }) => !note).length;
