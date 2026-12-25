import type { VDemRowKey } from "@/lib/peer-grouping/lens-metadata";
import { hueDistance, hueOf } from "./hue";

/**
 * Chart colours by role. The values live in src/app/styles/tokens.css, one
 * light and one dark each, and palette.test.ts checks every set for contrast
 * and colour-blind separation. Text never takes one of these colours.
 */

/** Series and named things, in the only order they may be used. */
export const CHART_CATEGORICAL = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
  "var(--series-5)",
  "var(--series-6)",
  "var(--series-7)",
  "var(--series-8)",
] as const;

/** Parties in a chamber or a contest, largest first. */
export const CHART_PARTY = [
  "var(--party-1)",
  "var(--party-2)",
  "var(--party-3)",
  "var(--party-4)",
  "var(--party-5)",
  "var(--party-6)",
  "var(--party-7)",
  "var(--party-8)",
] as const;

/** Hue of each party slot in OKLCH degrees, about the same in both themes. */
const PARTY_HUES = [250, 107, 21, 192, 314, 125, 340, 60] as const;
/** Nearer than this, two hues of similar lightness read as one party. */
const SAME_HUE = 28;

/**
 * Party slots that cannot be mistaken for a colour already on the chart, such
 * as one a source gives a party.
 */
export function partySlotsBeside(worn: Iterable<string | undefined>): string[] {
  const taken = [...worn].filter((color) => color !== undefined);
  return CHART_PARTY.filter((slot, i) =>
    taken.every((color) => {
      const measured = hueOf(color);
      return color !== slot && !(measured && measured.chroma > 0.04 && hueDistance(measured.hue, PARTY_HUES[i]) < SAME_HUE);
    }),
  );
}

/** Slots that are too pale for a light page on their own. */
const PALE: ReadonlySet<string> = new Set(["var(--series-2)", "var(--series-4)", "var(--party-2)", "var(--party-4)", "var(--system-list)"]);

/**
 * Whether a mark of this colour needs an edge to stand off the page: a pale
 * slot, or a colour a source gives a party that is too pale for a light page or
 * too dark for a dark one. charts.css works it out from the colour itself: a
 * darker edge on a light page, a lighter tone of the whole mark on a dark one.
 * In the theme where the mark is clear on its own nothing changes.
 */
export const needsEdge = (color: string | undefined): boolean => {
  if (color === undefined) return false;
  const lightness = hueOf(color)?.lightness;
  return PALE.has(color) || (lightness !== undefined && (lightness > 0.63 || lightness < 0.55));
};

/** How much of something, least to most. One hue. */
export const CHART_SEQUENTIAL = [
  "var(--seq-1)",
  "var(--seq-2)",
  "var(--seq-3)",
  "var(--seq-4)",
  "var(--seq-5)",
] as const;

/** The two steps under the first, only for cells with a line around them that print their number. */
export const CHART_TINTS = ["var(--seq-tint-1)", "var(--seq-tint-2)"] as const;
/** An amount with no other identity: the bars of a list, a share of a whole, an area. */
export const CHART_AMOUNT = "var(--seq-3)";
/** The same, where a stronger one stands beside it. */
export const CHART_AMOUNT_SOFT = "var(--seq-1)";
export const CHART_AMOUNT_STRONG = "var(--seq-4)";

/** Below and above a named reference value. Neither side is the good one. */
export const CHART_DIVERGING = [
  "var(--below-2)",
  "var(--below-1)",
  "var(--reference)",
  "var(--above-1)",
  "var(--above-2)",
] as const;

/** Any mark that is not a series, a party, a class or the selection. */
export const CHART_NEUTRAL = "var(--mark)";
/** Marks that only give context to the selected one. */
export const CHART_CONTEXT = "var(--mark-soft)";
/** Everyone behind the one thing a small figure names, paler still. */
export const CHART_FAINT = "var(--chart-faint)";
/** The one country, party or point the figure is about. */
export const CHART_SELECTED = "var(--here)";
/** A published interval. */
export const CHART_INTERVAL = "var(--interval)";

/**
 * V-Dem Regimes of the World, the publisher's four classes. The hues name the
 * classes and rank nothing. Bjørnskov-Rode classes have no colours here: they
 * must not share these hues, and their presidential flag needs a codebook check
 * before any new chart uses it.
 */
export const REGIME_CLASSES: readonly { key: VDemRowKey; label: string; color: string }[] = [
  { key: "Liberal Democracy", label: "Liberal democracy", color: "var(--class-lib)" },
  { key: "Electoral Democracy", label: "Electoral democracy", color: "var(--class-eld)" },
  { key: "Electoral Autocracy", label: "Electoral autocracy", color: "var(--class-ela)" },
  { key: "Closed Autocracy", label: "Closed autocracy", color: "var(--class-cla)" },
];

/** Publishers whose figures Civica shows side by side, by the start of their name. */
export const PUBLISHER_COLORS = {
  "V-Dem": "var(--publisher-vdem)",
  "World Bank": "var(--publisher-wb)",
  "Transparency International": "var(--publisher-ti)",
  UNDP: "var(--publisher-undp)",
  Wikidata: "var(--publisher-wd)",
  "Freedom House": "var(--publisher-fh)",
  CIA: "var(--publisher-cia)",
  "United Nations": "var(--publisher-un)",
  IMF: "var(--publisher-imf)",
  ONS: "var(--publisher-ons)",
} as const;

/** The colour a publisher keeps on every page. One without its own takes the neutral. */
export function publisherColor(name: string): string {
  // The UN's statistics division signs as "UN"; its development programme is another publisher, with a colour of its own.
  const own = name.replace(/^United Nations Development Programme\b/, "UNDP").replace(/^UN\b/, "United Nations");
  const known = Object.entries(PUBLISHER_COLORS).find(([publisher]) => own.startsWith(publisher));
  return known ? known[1] : CHART_CONTEXT;
}

/** Branches of government, and the voters who start the chain. */
export const BRANCH_COLORS = {
  electorate: "var(--branch-elec)",
  executive: "var(--branch-exec)",
  legislative: "var(--branch-leg)",
  judicial: "var(--branch-jud)",
} as const;

/**
 * Families of electoral rules. Their own set, because the diagrams beside the
 * map give the first party colours to parties.
 */
export const ELECTORAL_SYSTEM_COLORS = {
  pr: "var(--system-list)",
  fptp: "var(--system-plurality)",
  mixed: "var(--system-mixed)",
  trs: "var(--system-rounds)",
  ranked: "var(--system-ranked)",
  other: "var(--system-other)",
} as const;

export interface ColorAssignment {
  /** The entity's colour, or the overflow colour when it has no slot of its own. */
  colorOf(key: string): string;
  /** Entities with a slot, in slot order. */
  readonly colored: readonly string[];
  /** Entities past the last slot. Group them as one labelled "Other". */
  readonly overflow: readonly string[];
}

/**
 * Gives each entity a colour it keeps. Pass the FULL set in its canonical
 * order, before any filter or sort, and look colours up from the result; pass
 * `previous` when the set itself changes, so that adding or removing one entity
 * repaints none of the others. Slots are never reused or invented.
 */
export function assignColors(
  entities: readonly string[],
  options: { slots?: readonly string[]; overflowColor?: string; previous?: ColorAssignment } = {},
): ColorAssignment {
  const { slots = CHART_CATEGORICAL, overflowColor = CHART_CONTEXT, previous } = options;
  const keys = [...new Set(entities)];
  const bySlot = new Map<string, string>();
  for (const key of keys) {
    if (previous?.colored.includes(key)) bySlot.set(previous.colorOf(key), key);
  }
  const kept = new Set(bySlot.values());
  const waiting = keys.filter((key) => !kept.has(key));
  for (const slot of slots) {
    if (bySlot.has(slot)) continue;
    const next = waiting.shift();
    if (next === undefined) break;
    bySlot.set(slot, next);
  }
  const colors = new Map([...bySlot].map(([slot, key]) => [key, slot]));
  return {
    colorOf: (key) => colors.get(key) ?? overflowColor,
    colored: slots.flatMap((slot) => bySlot.get(slot) ?? []),
    overflow: waiting,
  };
}
