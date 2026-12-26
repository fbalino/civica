import { amount, dated, shortAmount, yearText, type Amount } from "./amount";
import { lowerFirst } from "@/lib/text/case";
import { fieldLabel } from "./labels";
import type { Entry, Leaf } from "./read";

/**
 * How an entry is set. A shape is used only when every value fits it; anything
 * else falls back to a set of labelled values, so no country can break a row
 * and no value can be lost. `leavesOf` is that promise, and the tests hold
 * every shape to it.
 */

interface RowBase {
  id: string;
  label: string;
  /** Remarks and leftover values, printed under the row. */
  notes: Leaf[];
}

export interface Part {
  name: string;
  text: string;
  value: number;
  /** The fact the part prints. Missing when one text lists all the parts. */
  leaf?: Leaf;
  /** What the source does not name. */
  other: boolean;
}

export interface TextRow extends RowBase { kind: "text"; leaf: Leaf }
/** One measure by year. Two or more figures are drawn. */
export interface SeriesRow extends RowBase { kind: "series"; points: { leaf: Leaf; year: number; value: number }[] }
/** Male and female, with their total when the source gives it. */
export interface PairRow extends RowBase { kind: "pair"; total: Leaf | null; pair: { name: string; leaf: Leaf; value: number }[]; percent: boolean }
export interface AgesRow extends RowBase { kind: "ages"; year: string; groups: { leaf: Leaf; name: string; share: string; male: number; female: number }[] }
/** Access among everyone, in cities and in the countryside. `missing` holds the ones the source files as "NA". */
export interface AccessRow extends RowBase { kind: "access"; year: string; groups: { name: string; leaf: Leaf; value: number; without: Leaf | null }[]; missing: { name: string; leaves: Leaf[] }[] }
/** Parts of one whole. `rest` is what the parts leave out, as a share of it. */
export interface CompositionRow extends RowBase {
  kind: "composition";
  total: Leaf | null;
  parts: Part[];
  whole: number;
  rest: number;
  /** What the figures are, once: "Share of GDP, 2024 est." */
  caption: string;
  /** Parts of one of the parts, such as arable land. */
  within: { name: string; leaves: Leaf[] } | null;
  /** The single text the parts were read from. */
  listed: Leaf | null;
}
/** Amounts that do not add up to a whole: other years, or some below zero. */
export interface AmountsRow extends RowBase { kind: "amounts"; total: Leaf | null; parts: Part[]; caption: string; within: CompositionRow["within"] }
export interface SetRow extends RowBase { kind: "set"; year: string; items: { label: string; leaf: Leaf }[] }
/** Entries with the same fields, side by side. */
export interface TableRow extends RowBase { kind: "table"; columns: string[]; rows: { label: string; cells: (Leaf | null)[] }[]; folded: boolean }

export type Row = TextRow | SeriesRow | PairRow | AgesRow | AccessRow | CompositionRow | AmountsRow | SetRow | TableRow;

export function leavesOf(row: Row): Leaf[] {
  const own = (): (Leaf | null | undefined)[] => {
    switch (row.kind) {
      case "text":
        return [row.leaf];
      case "series":
        return row.points.map(({ leaf }) => leaf);
      case "pair":
        return [row.total, ...row.pair.map(({ leaf }) => leaf)];
      case "ages":
        return row.groups.map(({ leaf }) => leaf);
      case "access":
        return [...row.groups.flatMap(({ leaf, without }) => [leaf, without]), ...row.missing.flatMap(({ leaves }) => leaves)];
      case "composition":
        return [row.total, row.listed, ...row.parts.map(({ leaf }) => leaf), ...(row.within?.leaves ?? [])];
      case "amounts":
        return [row.total, ...row.parts.map(({ leaf }) => leaf), ...(row.within?.leaves ?? [])];
      case "set":
        return row.items.map(({ leaf }) => leaf);
      case "table":
        return row.rows.flatMap(({ cells }) => cells);
    }
  };
  return [...own().filter((leaf) => leaf != null), ...row.notes];
}

type Shape = (entry: Entry, facts: Leaf[], base: RowBase) => Row | null;

const isTotal = ({ field }: Leaf) => /^total\b/i.test(field) && !/withdrawal/i.test(field);
const oneYear = (leaves: readonly Leaf[]) => {
  const years = new Set(leaves.map(({ text }) => yearText(dated(text))));
  return years.size === 1 ? [...years][0] : null;
};

const series: Shape = (_, facts, base) => {
  const points = facts.flatMap((leaf) => {
    const year = leaf.field.match(/\s((?:19|20)\d\d)$/)?.[1];
    const read = year ? amount(dated(leaf.text).text) : null;
    return year && read ? [{ leaf, year: Number(year), value: read.value, unit: read.unit }] : [];
  });
  const left = facts.filter((leaf) => !points.some((point) => point.leaf === leaf));
  if (points.length === 0 || new Set(points.map(({ year }) => year)).size !== points.length) return null;
  if (new Set(points.map(({ unit }) => unit)).size > 1 || left.some(({ field }) => /\d{4}$/.test(field))) return null;
  points.sort((a, b) => a.year - b.year);
  return { ...base, kind: "series", points: points.map(({ leaf, year, value }) => ({ leaf, year, value })), notes: [...left, ...base.notes] };
};

const pair: Shape = (_, facts, base) => {
  const sides = ["Male", "Female"].map((name) => ({ name, leaf: facts.find(({ field }) => field.toLowerCase() === name.toLowerCase()) }));
  const total = facts.find(({ field }) => /^total(?: population)?$/i.test(field)) ?? null;
  const read = sides.flatMap(({ name, leaf }) => {
    const figure = leaf && amount(dated(leaf.text).text);
    return leaf && figure ? [{ name, leaf, ...figure }] : [];
  });
  if (read.length !== 2 || read[0].unit !== read[1].unit || facts.length !== read.length + (total ? 1 : 0)) return null;
  return { ...base, kind: "pair", total, pair: read.map(({ name, leaf, value }) => ({ name, leaf, value })), percent: read[0].unit.startsWith("%") };
};

const ages: Shape = (entry, facts, base) => {
  if (entry.name !== "age structure") return null;
  const groups = facts.flatMap((leaf) => {
    const match = leaf.text.match(/^([\d.]+)%.*?\bmale ([\d,]+)\/female ([\d,]+)\)?/);
    const count = (text: string) => Number(text.replaceAll(",", ""));
    return match ? [{ leaf, name: fieldLabel(leaf.field).replace(/ years/, ""), share: `${match[1]}%`, male: count(match[2]), female: count(match[3]) }] : [];
  });
  if (groups.length < 2 || groups.length !== facts.length) return null;
  const year = facts.map(({ text }) => yearText(dated(text))).find(Boolean) ?? "";
  return { ...base, kind: "ages", year, groups };
};

const PLACES = [["total", "Everyone"], ["urban", "Cities"], ["rural", "Countryside"]] as const;

/** "NA (2020 est.)": a field filled in to say that there is no figure. */
const isNothing = ({ text }: Leaf) => /^N\/?A\.?$/i.test(dated(text).text);

const access: Shape = (_, facts, base) => {
  const find = (field: string) => facts.find((leaf) => leaf.field.toLowerCase() === field) ?? null;
  const groups = PLACES.flatMap(([key, name]) => {
    const leaf = find(`improved: ${key}`);
    const without = find(`unimproved: ${key}`);
    const read = leaf && amount(dated(leaf.text).text);
    return leaf && read?.unit.startsWith("%") && read.value >= 0 && read.value <= 100
      ? [{ name, leaf, value: read.value, without: without && !isNothing(without) ? without : null }]
      : [];
  });
  const missing = PLACES.flatMap(([key, name]) => {
    const leaves = [find(`improved: ${key}`), find(`unimproved: ${key}`)].filter((leaf) => leaf !== null && isNothing(leaf)) as Leaf[];
    return leaves.length > 0 && !groups.some((group) => group.name === name) ? [{ name, leaves }] : [];
  });
  const row: AccessRow = { ...base, kind: "access", year: "", groups, missing };
  const used = leavesOf(row).length - base.notes.length;
  const year = oneYear(facts.filter((leaf) => !isNothing(leaf)));
  return groups.length > 0 && used === facts.length && year !== null ? { ...row, year } : null;
};

const WHOLES = /^(?:land use|electricity generation sources|gdp - composition, by (?:sector of origin|end use)|alcohol consumption per capita|carbon dioxide emissions|methane emissions|total water withdrawal)$/;
/** Entries whose single text lists named shares. */
const LISTS = /^(?:religions|ethnic groups|exports - partners|imports - partners)$/;
/**
 * What a list leaves without a name: "other", "other or unspecified", "no
 * answer". "None" is an answer, and in France the second most common one;
 * "Other Christian" is a group.
 */
const OTHER = /^(?:and )?(?:others?(?=\s*(?:$|~|\/|or\b|and (?:un|none)))|unspecified\b|no (?:answer|response)\b|don.?t\s+know\b|no .+ available\b)/i;

const caption = (entry: Entry, unit: string, year: string) => {
  const what = unit.startsWith("%")
    ? /gdp/.test(entry.name) ? "Share of GDP" : /electricity/.test(entry.name) ? "Share of installed capacity" : /partners/.test(entry.name) ? "Share of trade" : /land/.test(entry.name) ? "Share of land" : "Share of people"
    : unit.startsWith("kt") ? "Thousand tonnes" : `${unit.charAt(0).toUpperCase()}${unit.slice(1)}`;
  return year ? `${what}, ${year}` : what;
};

/** The parts may miss a little of the whole, or pass it by rounding. Beyond that they are not its parts. */
function remainder(parts: readonly Part[], whole: number): number | null {
  const sum = parts.reduce((total, { value }) => total + value, 0);
  if (parts.length < 2 || whole <= 0 || parts.some(({ value }) => value < 0) || sum > whole * 1.03 || sum < whole * 0.2) return null;
  const rest = 1 - sum / whole;
  return rest > 0.02 ? rest : 0;
}

const byShare = (a: Part, b: Part) => Number(a.other) - Number(b.other) || b.value - a.value;

const composition: Shape = (entry, facts, base) => {
  if (!WHOLES.test(entry.name)) return null;
  const nested = facts.filter(({ field }) => field.includes(": "));
  const total = facts.find(isTotal) ?? null;
  const read = facts
    .filter((leaf) => leaf !== total && !nested.includes(leaf))
    .map((leaf) => ({ leaf, figure: amount(dated(leaf.text).text) }));
  const parents = new Set(nested.map(({ field }) => field.split(": ")[0]));
  if (read.length < 2 || read.some(({ figure }) => !figure) || parents.size > 1) return null;
  const units = new Set(read.map(({ figure }) => figure!.unit.replace(/^of /, "")));
  if (units.size > 1) return null;
  const parts: Part[] = read.map(({ leaf, figure }) => {
    const name = fieldLabel(leaf.field.replace(/^from (?:consumed )?/i, ""));
    return { leaf, name, text: shortAmount(dated(leaf.text).text), value: figure!.value, other: OTHER.test(name) };
  });
  const [unit] = units;
  const year = oneYear(read.map(({ leaf }) => leaf));
  const totalAmount = total && amount(dated(total.text).text);
  const whole = totalAmount?.value ?? (unit.startsWith("%") ? 100 : parts.reduce((sum, { value }) => sum + value, 0));
  const within = nested.length > 0 ? { name: fieldLabel([...parents][0]), leaves: nested } : null;
  const rest = total && !totalAmount ? null : year === null ? null : remainder(parts, whole);
  if (rest !== null) return { ...base, kind: "composition", total, parts: parts.sort(byShare), whole, rest, caption: caption(entry, unit, year ?? ""), within, listed: null };
  return { ...base, kind: "amounts", total, parts, caption: caption(entry, unit, year ?? ""), within };
};

/** Commas inside brackets belong to the name before them. */
function topLevel(text: string): string[] {
  let depth = 0;
  const pieces = [""];
  for (const letter of text) {
    if (letter === "(") depth += 1;
    if (letter === ")") depth -= 1;
    if ((letter === "," || letter === ";" || letter === "\n") && depth === 0) pieces.push("");
    else pieces[pieces.length - 1] += letter;
  }
  return pieces;
}

const list: Shape = (entry, facts, base) => {
  if (!LISTS.test(entry.name) || facts.length !== 1) return null;
  const [leaf] = facts;
  const { text, ...stamp } = dated(leaf.text);
  const parts = topLevel(text).flatMap((piece): Part[] => {
    const match = piece.trim().match(/^([^\d(<]+?)\s*(?:\([^)]*\)\s*)?(<?)(\d+(?:\.\d+)?)%/);
    return match ? [{ name: match[1].trim(), text: `${match[2]}${match[3]}%`, value: Number(match[3]), other: OTHER.test(match[1].trim()) }] : [];
  });
  // A name that comes back belongs to a second list, for other people or another year.
  if (new Set(parts.map(({ name }) => name.toLowerCase())).size !== parts.length) return null;
  const rest = remainder(parts, 100);
  if (rest === null) return null;
  return { ...base, kind: "composition", total: null, parts: parts.sort(byShare), whole: 100, rest, caption: caption(entry, "%", yearText({ text, ...stamp })), within: null, listed: leaf };
};

/**
 * Reading order inside a set, by the start of the Factbook's field name. The
 * database returns fields by the length of their name, so the order has to be
 * given. Anything else follows as stored.
 */
const FIELD_ORDER: readonly string[] = [
  "total", "large", "medium", "small", "very small", "size unknown",
  "land", "water", "territorial sea", "contiguous zone", "exclusive economic zone", "continental shelf",
  "at birth", "0-14", "15-64", "65 years",
  "conventional long form", "conventional short form", "local long form", "local short form", "former", "etymology",
  "chief of state", "head of government", "cabinet", "election/appointment", "most recent election", "election results", "expected date",
  "legislature name", "legislative structure", "chamber name", "number of seats", "electoral system", "scope of elections", "term in office", "parties elected", "percentage of women",
  "highest court", "judge selection", "subordinate courts",
  "chief of mission", "embassy", "chancery", "mailing address", "telephone", "fax", "email", "consulate",
  "production", "consumption", "exports", "imports", "proven reserves",
];

export function inReadingOrder(leaves: readonly Leaf[]): Leaf[] {
  const rank = ({ field }: Leaf) => {
    const found = FIELD_ORDER.findIndex((start) => field.toLowerCase().startsWith(start));
    return found < 0 ? FIELD_ORDER.length : found;
  };
  return [...leaves].sort((a, b) => rank(a) - rank(b));
}

const SHAPES: readonly Shape[] = [ages, access, series, pair, composition, list];

/**
 * "improved: urban" beside "unimproved: urban": a field inside another goes by
 * its own name only where the one it is in is printed too. Otherwise nobody
 * could tell what it is a part of.
 */
function labelIn({ field }: Leaf, beside: readonly Leaf[]): string {
  const [parent] = field.split(": ");
  const own = fieldLabel(field);
  return parent === field || beside.some((leaf) => leaf.field === parent) ? own : `${fieldLabel(parent)}, ${lowerFirst(own)}`;
}

/** The row an entry is set in. */
export function rowOf(entry: Entry): Row {
  const facts = entry.leaves.filter(({ note }) => !note);
  const base: RowBase = { id: entry.id, label: entry.label, notes: entry.leaves.filter(({ note }) => note) };
  if (facts.length === 0) return { ...base, kind: "text", leaf: entry.leaves[0], notes: entry.leaves.slice(1) };
  for (const shape of SHAPES) {
    const row = shape(entry, facts, base);
    if (row) return row;
  }
  if (facts.length === 1 && (!facts[0].field || /^(?:total|percent)\b/i.test(facts[0].field) || fieldLabel(facts[0].field) === entry.label)) {
    return { ...base, kind: "text", leaf: facts[0] };
  }
  const year = facts.length > 1 ? oneYear(facts) : null;
  const items = inReadingOrder(facts).map((leaf) => ({ label: leaf.field ? labelIn(leaf, facts) : entry.label, leaf }));
  return { ...base, kind: "set", year: year ?? "", items };
}

/** Entries with the same fields as one table. Null when fewer than two are there. */
export function tableOf(id: string, label: string, entries: readonly (Entry & { column: string })[], folded = false): TableRow | null {
  if (entries.length < 2) return null;
  const nameOf = ({ field }: Leaf) => fieldLabel(field).replace(/^(?:Embassy|Chancery)$/, "Address").replace(/^Total$/, "Subscriptions");
  const facts = entries.map(({ leaves }) => leaves.filter(({ note }) => !note));
  const labels = [...new Set(inReadingOrder(facts.flat()).map(nameOf))];
  // Two fields of one entry under one label would hide one of them.
  if (facts.some((leaves) => new Set(leaves.map(nameOf)).size !== leaves.length)) return null;
  return {
    kind: "table",
    id,
    label,
    columns: entries.map(({ column }) => column),
    rows: labels.map((name) => ({ label: name, cells: facts.map((leaves) => leaves.find((leaf) => nameOf(leaf) === name) ?? null) })),
    notes: entries.flatMap(({ leaves }) => leaves.filter(({ note }) => note)),
    folded,
  };
}

export type { Amount };
