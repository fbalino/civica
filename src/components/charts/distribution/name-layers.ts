import { placeLabels, type Layout, type PlacedLabel } from "@/lib/charts/labels";
import { LAYOUT_WIDTH } from "@/lib/charts/measure";

/** Height of the plane and radius of its dots, in pixels. */
export const HEIGHT = 380;
export const RADIUS = { chosen: 6, other: 3 } as const;

/** Widest first: what fits a plot still fits a wider one. */
export const PLANE_LAYOUTS = ["roomy", "wide", "narrow"] as const satisfies readonly Layout[];

/** Room the y axis takes, with its longest usual tick ("0.75"). */
const GUTTER = 48;

interface Named {
  key: string;
  label: string;
  x: number;
  y: number;
}

interface NameLayer {
  labels: readonly PlacedLabel[];
  /** Names of the numbered dots, in number order. */
  key: readonly string[];
}

/** Names and numbers for one plot width, none of them over a named dot or another label. */
function layerFor(layout: Layout, targets: readonly Named[]): NameLayer {
  // placeLabels knows two widths. A plot this much wider is one with that much less gutter.
  const gutter = layout === "roomy" ? GUTTER - (LAYOUT_WIDTH.roomy - LAYOUT_WIDTH.wide) : GUTTER;
  const place = (order: readonly Named[]) =>
    placeLabels(order.map((target) => ({ ...target, r: RADIUS.chosen })), { height: HEIGHT, gutter }).placed.filter(({ wideOnly }) => layout !== "narrow" || !wideOnly);
  const byX = [...targets].sort((a, b) => a.x - b.x || a.y - b.y);
  const byY = [...targets].sort((a, b) => a.y - b.y);
  // Earlier labels take the free space, so another order can fit more of them.
  const orders = [targets, byX, [...byX].reverse(), byY, [...byY].reverse()];
  const fitting = orders.map((order) => ({ order, held: new Set(place(order).map(({ key }) => key)) }));
  const { order, held } = fitting.reduce((best, next) => (next.held.size > best.held.size ? next : best));
  for (;;) {
    const numbered = byX.filter(({ key }) => !held.has(key));
    const labels = place([...order.filter(({ key }) => held.has(key)), ...numbered.map((target, i) => ({ ...target, label: String(i + 1) }))]);
    // A number can take the place of a name. Then that party gets a number too.
    const lost = [...held].filter((key) => !labels.some((label) => label.key === key));
    if (lost.length === 0) {
      // In a pile there may be no room even for a number. It is then set on its dot's right all the same: a
      // number in the list below with no number in the plot would be a party nobody can find.
      const forced = numbered.flatMap((target, i): PlacedLabel[] =>
        labels.some(({ key }) => key === target.key)
          ? []
          : [{ key: target.key, label: String(i + 1), x: target.x, y: target.y, dx: RADIUS.chosen + 3, dy: 0, align: "start", wideOnly: false }],
      );
      return { labels: [...labels, ...forced], key: numbered.map(({ label }) => label) };
    }
    for (const key of lost) held.delete(key);
  }
}

/**
 * A name beside every dot of the chosen country that has room for one. Names
 * may lie over the pale crowd behind, where a halo keeps them readable. The
 * rest are numbered from left to right and named in a list under the plot, so
 * that no party is left without its name on a phone.
 */
export function nameLayers(targets: readonly Named[]): Record<(typeof PLANE_LAYOUTS)[number], NameLayer> {
  const [roomy, wide, narrow] = PLANE_LAYOUTS.map((layout) => layerFor(layout, targets));
  return { roomy: wide.key.length < roomy.key.length ? wide : roomy, wide, narrow };
}
