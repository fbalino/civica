import type { VDemRowKey } from "@/lib/peer-grouping/lens-metadata";
import { hueDistance, hueOf } from "./hue";

/**
 * Chart colors by role. The values live in src/app/styles/tokens.css, one
 * light and one dark each, and palette.test.ts checks every set for contrast
 * and color-blind separation. Text never takes one of these colors.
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
 * Party slots that cannot be mistaken for a color already on the chart, such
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
 * Whether a mark of this color needs an edge to stand off the page: a pale
 * slot, or a color a source gives a party that is too pale for a light page or
 * too dark for a dark one. charts.css works it out from the color itself: a
 * darker edge on a light page, a lighter tone of the whole mark on a dark one.
 * In the theme where the mark is clear on its own nothing changes.
 */
export const needsEdge = (color: string | undefined): boolean => {
  if (color === undefined) return false;
  const lightness = hueOf(color)?.lightness;
  return PALE.has(color) || (lightness !== undefined && (lightness > 0.63 || lightness < 0.55));
};

/** How much of something, least to most. Moves in both hue and lightness. */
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

/** Which kind of value ramp a measure takes: one direction, or two sides around a middle. */
export type ChartRamp = "sequential" | "diverging";

/**
 * Compact paint instruction for a mark on a ramp: either a CSS segment key
 * (`data-s`) plus optional mix weight (`--p`), or a direct token color. Lets
 * charts send ~16 bytes per dot/tick instead of a 60-byte `color-mix()` string
 * while rendering the exact same OKLab color with scripts off.
 */
export type RampPaint =
  | { readonly segment: "1" | "2" | "3" | "4" | "b1" | "b2" | "a1" | "a2"; readonly weight?: number }
  | { readonly color: string };

const SEQ_SEGMENTS = ["1", "2", "3", "4"] as const;

function sequentialPaint(position: number): RampPaint {
  const t = Number.isFinite(position) ? Math.max(0, Math.min(1, position)) : 0.5;
  const last = CHART_SEQUENTIAL.length - 1;
  const scaled = t * last;
  const index = Math.min(last - 1, Math.floor(scaled));
  const frac = scaled - index;
  if (frac <= 0.005) return { color: CHART_SEQUENTIAL[index] };
  if (frac >= 0.995) return { color: CHART_SEQUENTIAL[index + 1] };
  return { segment: SEQ_SEGMENTS[index], weight: Math.round((1 - frac) * 100) };
}

function divergingPaint(
  value: number,
  domain: readonly [number, number],
  center = 0,
  reach?: number,
): RampPaint {
  if (!Number.isFinite(value)) return { color: CHART_DIVERGING[2] };
  const delta = value - center;
  if (delta === 0) return { color: CHART_DIVERGING[2] };
  const scale = reach ?? divergingReach(undefined, domain, center);
  const t = Math.sqrt(Math.min(1, Math.abs(delta) / Math.max(scale, 1e-9)));
  if (t <= 0.005) return { color: CHART_DIVERGING[2] };
  const neg = delta < 0;
  if (t < DIVERGING_MID) {
    const frac = t / DIVERGING_MID;
    if (frac >= 0.995) return { color: neg ? CHART_DIVERGING[1] : CHART_DIVERGING[3] };
    return { segment: neg ? "b1" : "a1", weight: Math.round((1 - frac) * 100) };
  }
  const frac = Math.min(1, (t - DIVERGING_MID) / (1 - DIVERGING_MID));
  if (frac <= 0.005) return { color: neg ? CHART_DIVERGING[1] : CHART_DIVERGING[3] };
  if (frac >= 0.995) return { color: neg ? CHART_DIVERGING[0] : CHART_DIVERGING[4] };
  return { segment: neg ? "b2" : "a2", weight: Math.round((1 - frac) * 100) };
}

/** Compact ramp paint for dots, ticks, and bars; charts.css turns `segment` + `weight` into `color-mix(in oklab, ...)`. */
export function rampPaint(
  value: number,
  options: { ramp: ChartRamp; domain: readonly [number, number]; powers?: boolean; center?: number; reach?: number },
): RampPaint {
  const { ramp, domain, powers = false, center = 0, reach } = options;
  if (ramp === "diverging") return divergingPaint(value, domain, center, reach);
  const [low, high] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]];
  if (powers) {
    if (value <= 0 || low <= 0 || high <= low) return { color: CHART_SEQUENTIAL[0] };
    const position = (Math.log10(value) - Math.log10(low)) / (Math.log10(high) - Math.log10(low));
    return sequentialPaint(position);
  }
  const span = high - low;
  const position = span > 0 ? (value - low) / span : 0.5;
  return sequentialPaint(position);
}

/** Smoothly interpolates in OKLab between adjacent design-token stops. */
function interpolateStops(stops: readonly string[], position: number): string {
  const t = Number.isFinite(position) ? Math.max(0, Math.min(1, position)) : 0.5;
  const last = stops.length - 1;
  const scaled = t * last;
  const index = Math.min(last - 1, Math.floor(scaled));
  const frac = scaled - index;
  if (frac <= 0.005) return stops[index];
  if (frac >= 0.995) return stops[index + 1];
  const weight = Math.round((1 - frac) * 100);
  return `color-mix(in oklab, ${stops[index]} ${weight}%, ${stops[index + 1]})`;
}

/** Maps a normalized axis position in [0, 1] smoothly along the sequential ramp in OKLCH/OKLab. */
export function sequentialColor(position: number): string {
  return interpolateStops(CHART_SEQUENTIAL, position);
}

/**
 * Computes the distance from `center` where a two-hue diverging ramp reaches
 * its strongest color: the 90th percentile of `|value - center|` across the
 * drawn values (clamped to `domain`), with a small floor so flat datasets never
 * collapse. Falls back to 35% of the wider arm when no values are passed.
 */
export function divergingReach(
  values: readonly number[] | undefined,
  domain: readonly [number, number],
  center = 0,
): number {
  const [low, high] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]];
  const span = Math.max(high - low, 1e-9);
  const floor = span * 0.08;
  if (!values || values.length === 0) {
    return Math.max(Math.max(center - low, high - center) * 0.35, floor);
  }
  const distances = values
    .filter((v) => Number.isFinite(v))
    .map((v) => Math.abs(Math.max(low, Math.min(high, v)) - center))
    .sort((a, b) => a - b);
  if (distances.length === 0) return Math.max(span * 0.35, floor);
  const p90 = distances[Math.min(distances.length - 1, Math.floor((distances.length - 1) * 0.9))];
  return Math.max(p90, floor);
}

/**
 * Square-root position along one diverging arm: leaves neutral quickly (clear
 * hue past ~0.5, full mid-step around 1/8 of `reach`, strongest color at
 * `reach` = p90 of distance from zero).
 */
const DIVERGING_MID = 0.35;

function mixArm(mid: string, outer: string, t: number): string {
  if (t <= 0.005) return CHART_DIVERGING[2];
  if (t < DIVERGING_MID) {
    const frac = t / DIVERGING_MID;
    if (frac >= 0.995) return mid;
    return `color-mix(in oklab, ${CHART_DIVERGING[2]} ${Math.round((1 - frac) * 100)}%, ${mid})`;
  }
  const frac = Math.min(1, (t - DIVERGING_MID) / (1 - DIVERGING_MID));
  if (frac <= 0.005) return mid;
  if (frac >= 0.995) return outer;
  return `color-mix(in oklab, ${mid} ${Math.round((1 - frac) * 100)}%, ${outer})`;
}

/**
 * Maps a value around a meaningful middle (usually zero) smoothly along the
 * diverging ramp. Uses a square-root curve scaled to `reach` (the 90th
 * percentile of distance from zero), so values right near zero stay quiet,
 * countries just below and above zero are clearly distinct, and the strongest
 * hue is reached near the 90th percentile rather than at extreme outliers.
 */
export function divergingColor(
  value: number,
  domain: readonly [number, number],
  center = 0,
  reach?: number,
): string {
  if (!Number.isFinite(value)) return CHART_DIVERGING[2];
  const delta = value - center;
  if (delta === 0) return CHART_DIVERGING[2];
  const scale = reach ?? divergingReach(undefined, domain, center);
  const t = Math.sqrt(Math.min(1, Math.abs(delta) / Math.max(scale, 1e-9)));
  return delta < 0
    ? mixArm(CHART_DIVERGING[1], CHART_DIVERGING[0], t)
    : mixArm(CHART_DIVERGING[3], CHART_DIVERGING[4], t);
}

/**
 * Builds an axis-true CSS gradient for a diverging legend strip using the exact
 * same square-root mapping as the dots, sampled along `[low, high]` with an
 * explicit stop at `center`.
 */
export function divergingGradient(
  domain: readonly [number, number],
  { center = 0, reach }: { center?: number; reach?: number } = {},
): string {
  const [low, high] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]];
  const span = Math.max(high - low, 1e-9);
  const scale = reach ?? divergingReach(undefined, domain, center);
  const points = new Set<number>();
  const STEPS = 16;
  for (let i = 0; i <= STEPS; i += 1) points.add(low + (span * i) / STEPS);
  if (center > low && center < high) {
    points.add(center);
    // Extra samples right beside zero so the square-root rise renders crisply.
    for (const offset of [-0.5, 0.5, -1, 1]) {
      const candidate = center + offset;
      if (candidate > low && candidate < high) points.add(candidate);
    }
  }
  const stops = [...points]
    .sort((a, b) => a - b)
    .map((v) => `${divergingColor(v, domain, center, scale)} ${Math.round(((v - low) / span) * 1000) / 10}%`);
  return `linear-gradient(in oklab to right, ${stops.join(", ")})`;
}

/**
 * The color a value takes on its chart and in the table under it, so dots,
 * bars, ticks, and legend always agree. On a powers-of-ten axis (`powers`),
 * position follows `log10(value)` just like the axis itself.
 */
export function rampColor(
  value: number,
  options: { ramp: ChartRamp; domain: readonly [number, number]; powers?: boolean; center?: number; reach?: number },
): string {
  const { ramp, domain, powers = false, center = 0, reach } = options;
  if (ramp === "diverging") return divergingColor(value, domain, center, reach);
  const [low, high] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]];
  if (powers) {
    if (value <= 0 || low <= 0 || high <= low) return CHART_SEQUENTIAL[0];
    const position = (Math.log10(value) - Math.log10(low)) / (Math.log10(high) - Math.log10(low));
    return sequentialColor(position);
  }
  const span = high - low;
  const position = span > 0 ? (value - low) / span : 0.5;
  return sequentialColor(position);
}

/** Canonical continent order, so every continent keeps the same color on every chart. */
export const CONTINENT_ORDER = [
  "Africa",
  "Asia",
  "Europe",
  "North America",
  "Oceania",
  "South America",
] as const;

/** Fixed balanced role per continent; all six clear 3:1 on their own so every dot keeps the same size. */
export const CONTINENT_COLORS: Readonly<Record<string, string>> = {
  Africa: "var(--region-africa)",
  Asia: "var(--region-asia)",
  Europe: "var(--region-europe)",
  "North America": "var(--region-namerica)",
  Oceania: "var(--region-oceania)",
  "South America": "var(--region-samerica)",
};

/** The color a continent keeps across rankings and conditions charts. */
export function continentColor(continent: string | null | undefined): string {
  if (!continent) return CHART_CONTEXT;
  return CONTINENT_COLORS[continent] ?? CHART_CONTEXT;
}

/** Any mark that is not a series, a party, a class or the selection. */
export const CHART_NEUTRAL = "var(--mark)";
/** Marks that only give context to the selected one. */
export const CHART_CONTEXT = "var(--mark-soft)";
/** The one country, party or point the figure is about. */
export const CHART_SELECTED = "var(--here)";
/** A published interval. */
export const CHART_INTERVAL = "var(--interval)";

/**
 * V-Dem Regimes of the World, the publisher's four classes. The hues name the
 * classes and rank nothing. Bjørnskov-Rode classes have no colors here: they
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

/** The color a publisher keeps on every page. One without its own takes the neutral. */
export function publisherColor(name: string): string {
  // The UN's statistics division signs as "UN"; its development programme is another publisher, with a color of its own.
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
 * map give the first party colors to parties.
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
  /** The entity's color, or the overflow color when it has no slot of its own. */
  colorOf(key: string): string;
  /** Entities with a slot, in slot order. */
  readonly colored: readonly string[];
  /** Entities past the last slot. Group them as one labelled "Other". */
  readonly overflow: readonly string[];
}

/**
 * Gives each entity a color it keeps. Pass the FULL set in its canonical
 * order, before any filter or sort, and look colors up from the result; pass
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
