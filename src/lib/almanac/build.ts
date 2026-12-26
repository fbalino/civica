import { chambersOf } from "@/lib/country/factbook-government";
import { slugify } from "@/lib/text/slugify";
import { ALMANAC_PLAN, HOME_SUBJECT, type LeadPlan, type SubjectPlan } from "./plan";
import { withFactKeys } from "./reconcile";
import { factCount, readSection, type Entry, type Leaf } from "./read";
import { leavesOf, rowOf, tableOf, type Row } from "./rows";

export interface LeadFigure {
  title: string;
  /** The fact set large. */
  leaf: Leaf;
  /** The row it came from, with everything that stays beside it. */
  row: Row;
}

export interface Theme {
  id: string;
  title: string;
  count: number;
  /** Two columns of even height, for short rows. */
  columns: [Row[], Row[]];
  /** Tables, under the columns. */
  wide: Row[];
  /** Opens on request: what is inside, in a line. */
  folded: string | null;
}

export interface Subject {
  id: string;
  title: string;
  count: number;
  lead: LeadFigure[];
  features: Row[];
  themes: Theme[];
  /** Headings the Factbook files here too, printed once under another subject. */
  elsewhere: { id: string; label: string; href: string; subject: string }[];
  /** Headings the page prints whole before the Almanac, by the id they have here. */
  above: { id: string; label: string }[];
}

export interface Almanac {
  subjects: Subject[];
  count: number;
  /** Subjects the Factbook has nothing on for this place. They are named, never dropped in silence. */
  missing: { id: string; title: string }[];
}

/** Longer texts keep two lines until a reader asks for the rest. */
export const LONG_TEXT = 150;
const LEAD_TEXT = 64;
const MATE_TEXT = 62;

const samePrint = (a: Entry, b: Entry) =>
  a.leaves.length === b.leaves.length && a.leaves.every(({ field, text }, i) => field === b.leaves[i].field && text === b.leaves[i].text);

const CHAMBER_HEADING = { lower: "legislative branch - lower chamber", upper: "legislative branch - upper chamber", only: "legislative branch" } as const;
const SHARE_OF_WOMEN = "percentage of women in chamber";

/** The share of women in a chamber without members, with that said in the same cell: "0%, the chamber had been dissolved". */
function withEmptyChambers(entries: Entry[], government: unknown): Entry[] {
  const unseated = new Map(chambersOf(government).flatMap((chamber) => (chamber.unseated ? [[CHAMBER_HEADING[chamber.slot] as string, chamber.unseated] as const] : [])));
  if (unseated.size === 0) return entries;
  return entries.map((entry) => (unseated.has(entry.name) ? { ...entry, leaves: entry.leaves.map((leaf) => (leaf.field === SHARE_OF_WOMEN ? { ...leaf, text: `${leaf.text}, the chamber ${unseated.get(entry.name)}` } : leaf)) } : entry));
}

/** The entries of every subject, with each repeated heading left in one place. */
function placeEntries(sections: Readonly<Record<string, unknown>>) {
  const read = ALMANAC_PLAN.map((plan) => ({ plan, entries: withFactKeys(withEmptyChambers(readSection(plan.id, sections[plan.section]), sections.government)), elsewhere: [] as Subject["elsewhere"] }));
  for (const [i, subject] of read.entries()) {
    for (const entry of [...subject.entries]) {
      const twin = read.slice(i + 1).flatMap((other) => other.entries.filter((each) => each.name === entry.name && samePrint(entry, each)).map((each) => ({ other, each })))[0];
      if (!twin) continue;
      const secondKeeps = HOME_SUBJECT[entry.name] === twin.other.plan.id;
      const [keep, kept, drop, dropped] = secondKeeps ? [twin.other, twin.each, subject, entry] : [subject, entry, twin.other, twin.each];
      drop.entries.splice(drop.entries.indexOf(dropped), 1);
      drop.elsewhere.push({ id: dropped.id, label: kept.label, href: `#${kept.id}`, subject: keep.plan.title });
    }
  }
  return read;
}

const isShort = (leaf: Leaf, limit: number) => leaf.text.length < limit && !leaf.text.includes("\n");

/** Takes a lead figure out of its entry. What cannot come along stays behind in `rest`. */
function leadOf({ entry: name, field, title }: LeadPlan, entries: readonly Entry[]): { figure: LeadFigure; entry: Entry; rest: Entry | null } | null {
  const entry = entries.find((each) => each.name === name);
  if (!entry) return null;
  const row = rowOf(entry);
  const whole = (leaf: Leaf | undefined | null) => (leaf && isShort(leaf, LEAD_TEXT) && !/^NA\b/.test(leaf.text) ? { figure: { title: title ?? entry.label, leaf, row }, entry, rest: null } : null);
  if (row.kind === "series") return whole(row.points.at(-1)?.leaf);
  if (row.kind === "pair") return whole(row.total);
  if (row.kind === "text") return whole(row.leaf);
  if (row.kind !== "set") return null;
  const lead = entry.leaves.find((leaf) => leaf.field.toLowerCase() === field) ?? (field?.startsWith("total") ? entry.leaves.find((leaf) => /^total\b/i.test(leaf.field)) : undefined);
  if (!lead || !isShort(lead, LEAD_TEXT) || /^NA\b/.test(lead.text)) return null;
  const others = row.items.filter(({ leaf }) => leaf !== lead);
  if (others.length <= 3 && others.every(({ leaf }) => isShort(leaf, MATE_TEXT))) return whole(lead);
  return {
    figure: { title: title ?? entry.label, leaf: lead, row: { kind: "text", id: lead.id, label: entry.label, leaf: lead, notes: [] } },
    entry,
    rest: { ...entry, leaves: entry.leaves.filter((leaf) => leaf !== lead) },
  };
}

/** Rough height of a row in lines, only to share rows between two columns. */
function height(row: Row): number {
  const lines = (text: string, width: number) => (text.length > LONG_TEXT ? 3 : Math.max(1, Math.ceil(text.length / width)));
  const notes = row.notes.reduce((sum, { text }) => sum + 0.8 * lines(text, 70), 0);
  switch (row.kind) {
    case "text":
      return 1 + lines(row.leaf.text, 56) + notes;
    case "series":
      return (row.points.length > 1 ? 4.5 : 2) + notes;
    case "pair":
      return 3 + notes;
    case "set":
      return 1 + row.items.reduce((sum, { leaf }) => sum + 0.3 + lines(leaf.text, leaf.text.length > MATE_TEXT ? 56 : 28), 0) + notes;
    case "composition":
      return 4 + Math.ceil(row.parts.length / 2) + notes;
    default:
      return 2 + leavesOf(row).length + notes;
  }
}

/** More rows than this are simply dealt to the shorter column. */
const WEIGHED = 12;

/**
 * Two columns as even as the rows allow. Each keeps the source's order, the
 * first row stays first, and of two even splits the one that moves less wins.
 */
function inColumns(rows: readonly Row[]): [Row[], Row[]] {
  const heights = rows.map(height);
  const split = (isRight: (index: number) => boolean): [Row[], Row[]] => [rows.filter((_, i) => !isRight(i)), rows.filter((_, i) => isRight(i))];
  if (rows.length > WEIGHED) {
    const filled = [0, 0];
    const sides = heights.map((size) => {
      const side = filled[1] < filled[0] ? 1 : 0;
      filled[side] += size;
      return side;
    });
    return split((i) => sides[i] === 1);
  }
  let best = { cost: Infinity, sides: 0 };
  for (let sides = 0; sides < 2 ** Math.max(0, rows.length - 1); sides += 1) {
    const [filled, moved] = [[0, 0], { passed: 0, rows: 0 }];
    heights.forEach((size, i) => {
      const side = i > 0 && (sides >> (i - 1)) & 1 ? 1 : 0;
      filled[side] += size;
      if (side === 1) moved.passed += 1;
      else moved.rows += moved.passed;
    });
    const cost = Math.max(...filled) + moved.rows * 0.2;
    if (cost < best.cost) best = { cost, sides };
  }
  return split((i) => i > 0 && ((best.sides >> (i - 1)) & 1) === 1);
}

/** Entries that read better side by side. */
function tables(themeId: string, entries: readonly Entry[]): { rows: Row[]; used: Set<Entry> } {
  const used = new Set<Entry>();
  const rows: Row[] = [];
  const take = (id: string, label: string, names: Readonly<Record<string, string>>, folded = false) => {
    const found = Object.entries(names).flatMap(([name, column]) => entries.filter((entry) => entry.name === name).map((entry) => ({ ...entry, column, entry })));
    const table = tableOf(`${themeId}--${id}`, label, found, folded);
    if (!table) return;
    rows.push(table);
    for (const { entry } of found) used.add(entry);
  };
  take("chambers", "The two chambers", { "legislative branch - lower chamber": "Lower chamber", "legislative branch - upper chamber": "Upper chamber" });
  take("embassies", "Embassies and consulates", { "diplomatic representation in the us": "In the United States", "diplomatic representation from the us": "Of the United States" }, true);
  return { rows, used };
}

function themesOf(plan: SubjectPlan, entries: readonly Entry[]): Theme[] {
  const waiting = [...entries];
  const take = (pattern: RegExp) => {
    const found = waiting.filter(({ name }) => pattern.test(name));
    for (const entry of found) waiting.splice(waiting.indexOf(entry), 1);
    return found;
  };
  const planned = plan.themes.map(({ title, entries: patterns }) => ({ title, entries: patterns.flatMap(take) }));
  const groups = [...planned, { title: planned.length > 0 ? "More from the Factbook" : "", entries: waiting }].filter((group) => group.entries.length > 0);
  const lengths = (list: readonly Leaf[]) => list.reduce((sum, { text }) => sum + text.length, 0);
  return groups.map((group) => {
    const id = `${plan.id}--theme-${slugify(group.title || plan.title)}`;
    const { rows: wide, used } = tables(id, group.entries);
    const left = group.entries.filter((entry) => !used.has(entry));
    const leaves = group.entries.flatMap((entry) => entry.leaves);
    const long = lengths(leaves.filter(({ text }) => text.length > LONG_TEXT));
    const folds = plan.folds === true && long > 400 && long > lengths(leaves) * 0.55;
    return {
      id,
      title: group.title,
      count: factCount(leaves),
      columns: inColumns(left.map(rowOf)),
      wide,
      folded: folds ? group.entries.map(({ label }, i) => (i === 0 ? label : `${label.charAt(0).toLowerCase()}${label.slice(1)}`)).join(", ") : null,
    };
  });
}

const DRAWN: ReadonlySet<Row["kind"]> = new Set(["composition", "ages", "amounts"]);

/**
 * The Factbook of one place as subjects, themes and rows. `sections` holds the
 * stored sections by name. Every value it holds is in exactly one row; the
 * tests check that for every shape, and every place was checked once by hand.
 * `toldAbove` names what the page has already printed whole: a subject, or one
 * heading of a subject, which then leaves its name and a way back.
 */
export function buildAlmanac(sections: Readonly<Record<string, unknown>>, toldAbove: readonly string[] = []): Almanac {
  const subjects = placeEntries(sections)
    // A subject the page has already printed whole, under the same id.
    .filter(({ plan }) => !toldAbove.includes(plan.id))
    .flatMap(({ plan, entries, elsewhere }): Subject[] => {
    if (entries.length === 0 && elsewhere.length === 0) return [];
    const above = entries.filter(({ id }) => toldAbove.includes(id));
    let left = entries.filter((entry) => !above.includes(entry));
    const features = plan.features
      .flatMap((name) => left.filter((entry) => entry.name === name).map((entry) => ({ entry, row: rowOf(entry) })))
      .filter(({ row }) => DRAWN.has(row.kind))
      .slice(0, 2);
    left = left.filter((entry) => !features.some((feature) => feature.entry === entry));
    const lead: LeadFigure[] = [];
    for (const each of plan.lead) {
      const found = leadOf(each, left);
      if (!found) continue;
      lead.push(found.figure);
      left = left.flatMap((entry) => (entry !== found.entry ? [entry] : found.rest ? [found.rest] : []));
    }
    return [
      {
        id: plan.id,
        title: plan.title,
        count: factCount(entries.filter((entry) => !above.includes(entry)).flatMap(({ leaves }) => leaves)),
        lead,
        features: features.map(({ row }) => row),
        themes: themesOf(plan, left),
        elsewhere,
        above: above.map(({ id, label }) => ({ id, label })),
      },
    ];
  });
  return {
    subjects,
    count: subjects.reduce((sum, { count }) => sum + count, 0),
    missing: ALMANAC_PLAN.filter(({ id }) => !toldAbove.includes(id) && !subjects.some((subject) => subject.id === id)).map(({ id, title }) => ({ id, title })),
  };
}

/** Every value of a subject, in the order the page prints them. */
export const leavesInOrder = ({ lead, features, themes }: Subject): Leaf[] => [
  ...lead.flatMap(({ row }) => leavesOf(row)),
  ...features.flatMap(leavesOf),
  ...themes.flatMap(({ columns, wide }) => [...columns.flat(), ...wide].flatMap(leavesOf)),
];
