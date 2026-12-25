import type { VDemRowKey } from "@/lib/peer-grouping/lens-metadata";
import { hueDistance, hueOf } from "./hue";

/**
 * Chart colours by role. The values live in src/app/styles/charts.css, one
 * light and one dark each, and palette.test.ts checks every set for contrast
 * and colour-blind separation. Text never takes one of these colours.
 */

/** Series and named things, in the only order they may be used. */
export const CHART_CATEGORICAL = [
  "var(--chart-cat-1)",
  "var(--chart-cat-2)",
  "var(--chart-cat-3)",
  "var(--chart-cat-4)",
  "var(--chart-cat-5)",
  "var(--chart-cat-6)",
  "var(--chart-cat-7)",
  "var(--chart-cat-8)",
] as const;

/** Parties in a chamber or a contest, largest first. */
export const CHART_PARTY = [
  "var(--chart-party-1)",
  "var(--chart-party-2)",
  "var(--chart-party-3)",
  "var(--chart-party-4)",
  "var(--chart-party-5)",
  "var(--chart-party-6)",
  "var(--chart-party-7)",
  "var(--chart-party-8)",
] as const;

/** Hue of each party slot in OKLCH degrees, about the same in both themes. */
const PARTY_HUES = [250, 95, 17, 186, 300, 126, 346, 60] as const;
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

/** How much of something, least to most. One hue. */
export const CHART_SEQUENTIAL = [
  "var(--chart-seq-1)",
  "var(--chart-seq-2)",
  "var(--chart-seq-3)",
  "var(--chart-seq-4)",
  "var(--chart-seq-5)",
] as const;

/** Below and above a named reference value. Neither side is the good one. */
export const CHART_DIVERGING = [
  "var(--chart-below-2)",
  "var(--chart-below-1)",
  "var(--chart-reference)",
  "var(--chart-above-1)",
  "var(--chart-above-2)",
] as const;

/** Any mark that is not a series, a party, a class or the selection. */
export const CHART_NEUTRAL = "var(--chart-neutral)";
/** Marks that only give context to the selected one. */
export const CHART_CONTEXT = "var(--chart-context)";
/** A crowd behind named marks, pale enough for their names to be read over it. */
export const CHART_FAINT = "var(--chart-faint)";
/** The one country, party or point the figure is about. */
export const CHART_SELECTED = "var(--chart-selected)";
/** A published interval. */
export const CHART_INTERVAL = "var(--chart-interval)";

/**
 * V-Dem Regimes of the World, the publisher's four classes. The hues name the
 * classes and rank nothing. Bjørnskov-Rode classes have no colours here: they
 * must not share these hues, and their presidential flag needs a codebook check
 * before any new chart uses it.
 */
export const REGIME_CLASSES: readonly { key: VDemRowKey; label: string; color: string }[] = [
  { key: "Liberal Democracy", label: "Liberal democracy", color: "var(--chart-regime-liberal-democracy)" },
  { key: "Electoral Democracy", label: "Electoral democracy", color: "var(--chart-regime-electoral-democracy)" },
  { key: "Electoral Autocracy", label: "Electoral autocracy", color: "var(--chart-regime-electoral-autocracy)" },
  { key: "Closed Autocracy", label: "Closed autocracy", color: "var(--chart-regime-closed-autocracy)" },
];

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
