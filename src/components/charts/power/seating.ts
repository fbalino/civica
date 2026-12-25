import { CHART_TEXT, estimateTextWidth, hemicycleLayout, LAYOUT_WIDTH, round2 } from "@/lib/charts";
import type { Bloc } from "./chamber";

export type SeatForm = "hemicycle" | "grid";

/** A chamber drawn in seat widths. One seat is one unit wide in every chamber and form. */
export interface Seating {
  width: number;
  height: number;
  /** In reading order, left to right. `angle` is where a seat stands on the arc, in degrees from upright. */
  seats: { x: number; y: number; angle: number }[];
  /** Where a majority is complete, right after the last seat it needs: a tick outside the arc, or a full line through a grid. `inner` is a second tick, inside the arc. Null for a single seat. */
  majority: { d: string; inner?: string; label: { x: number; y: number } } | null;
  /** Room inside the arc, in units. Null for a grid. */
  hollow: { cx: number; cy: number; radius: number } | null;
}

/** How far the majority line runs past the seats, in seat widths. */
export const TICK = 0.55;

export function seating(total: number, form: SeatForm): Seating {
  return form === "grid" ? gridSeating(total) : arcSeating(total);
}

function arcSeating(total: number): Seating {
  const layout = hemicycleLayout(total);
  const cx = layout.width / 2;
  const cy = cx;
  const polar = ({ x, y }: { x: number; y: number }) => ({ radius: Math.hypot(x - cx, cy - y), angle: Math.atan2(Math.max(0, cy - y), x - cx) });
  const at = (radius: number, angle: number) => ({ x: round2(cx + Math.cos(angle) * radius), y: round2(cy - Math.sin(angle) * radius) });
  let majority: Seating["majority"] = null;
  if (layout.majority) {
    // Outside the arc and inside it, never over a seat: rows part at slightly different angles.
    const { radius, angle } = polar(layout.majority.top);
    const [foot, head] = [at(radius, angle), at(radius + TICK, angle)];
    const inner = Math.min(...layout.seats.map((seat) => polar(seat).radius)) - 0.5;
    const [near, far] = [at(inner, angle), at(Math.max(0, inner - TICK), angle)];
    majority = { d: `M${foot.x} ${foot.y}L${head.x} ${head.y}`, inner: `M${near.x} ${near.y}L${far.x} ${far.y}`, label: head };
  }
  const radii = layout.seats.map((seat) => polar(seat).radius);
  return {
    width: layout.width,
    height: layout.height,
    seats: layout.seats.map(({ x, y }) => ({ x, y, angle: round2(90 - (polar({ x, y }).angle * 180) / Math.PI) })),
    majority,
    hollow: { cx, cy, radius: round2(Math.max(0, Math.min(...radii) - 0.5)) },
  };
}

/** Rows of seats filled top to bottom, then left to right, so each party is one block. */
function gridSeating(total: number): Seating {
  const rows = Math.max(1, Math.min(total, Math.round(Math.sqrt(total / 2.6))));
  const columns = Math.ceil(total / rows);
  const cell = (i: number) => ({ column: Math.floor(i / rows), row: i % rows });
  const seats = Array.from({ length: total }, (_, i) => {
    const { column, row } = cell(i);
    return { x: column + 0.5, y: row + 0.5, angle: 0 };
  });
  let majority: Seating["majority"] = null;
  if (total > 1) {
    const { column, row } = cell(Math.floor(total / 2) + 1);
    const d =
      row === 0
        ? `M${column} ${-TICK}V${rows}`
        : `M${column + 1} ${-TICK}V${row}H${column}V${rows}`;
    majority = { d, label: { x: row === 0 ? column : column + 1, y: -TICK } };
  }
  return { width: columns, height: rows, seats, majority, hollow: null };
}

/** Where a bloc's name wants to be: just outside its seats, reading away from them. */
interface LabelSpot {
  /** In units of the seating. */
  x: number;
  y: number;
  /** Pixels to move outward, so that text clears the seats at any size. */
  dx: number;
  dy: number;
  align: "start" | "center" | "end";
}

export interface BlocLabel extends LabelSpot {
  id: string;
  text: string;
}

export interface BlocLabels {
  labels: BlocLabel[];
  /** Room the names need left and right of the drawing, in pixels. */
  left: number;
  right: number;
}

const SIDE = { narrow: 50, wide: 132 } as const;
/** In one column of several the seats need the width more than whole names do. */
const COLUMN_SIDE = { narrow: 50, wide: 76 } as const;
const GAP = 6;
/** Letters of a name that fits beside a chamber on a phone as it is. */
const SHORT_NAME = 9;
/** Where along its bloc a name may stand, best first. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95] as const;

/**
 * Names the blocs around a drawing, largest first, and leaves out the ones
 * that would touch another name, the majority label or the edge of the page.
 * `unit` is the smallest number of pixels a seat can get in this layout; more
 * room only moves names further apart. Every bloc is also in the legend, so a
 * name left out here is never lost.
 */
export function placeBlocLabels(
  plan: Seating,
  blocs: readonly Bloc[],
  options: { layout: "narrow" | "wide"; unit: number; majorityText: string; column?: boolean; /** The shares of the arc the bracket spans: from the last seat held to the majority. */ bracket?: Span },
): BlocLabels {
  const { layout, unit, majorityText, column = false, bracket } = options;
  const side = (column ? COLUMN_SIDE : SIDE)[layout];
  const taken: Box[] = plan.majority ? [boxOf({ ...plan.majority.label, dx: 0, dy: -CHART_TEXT.line / 2 - 2, align: "center" }, majorityText, unit)] : [];
  const placed: BlocLabel[] = [];
  let [left, right] = [0, 0];
  let first = 0;
  const blocks = blocs.map((bloc) => ({ bloc, seats: plan.seats.slice(first, (first += bloc.seats)) }));
  const tryAt = (id: string, text: string, spot: LabelSpot): boolean => {
    const box = boxOf(spot, text, unit);
    const need = { left: Math.max(0, -box.left), right: Math.max(0, box.right - plan.width * unit) };
    if (need.left > side || need.right > side) return false;
    if (taken.some((other) => box.left < other.right + GAP && other.left < box.right + GAP && box.top < other.bottom && other.top < box.bottom)) return false;
    taken.push(box);
    placed.push({ id, text, ...spot });
    left = Math.max(left, Math.ceil(need.left));
    right = Math.max(right, Math.ceil(need.right));
    return true;
  };
  for (const { bloc, seats } of blocks.filter(({ bloc: { kind } }) => kind !== "unattributed").sort((a, b) => b.bloc.seats - a.bloc.seats)) {
    const short = [bloc.short, bloc.seats].filter(Boolean).join(" ");
    const whole = `${bloc.name} ${bloc.seats}`;
    // A number alone names nobody: the list under the chamber has every name. A column prints one kind of name, the abbreviation where there is one.
    const texts = layout === "narrow" ? (bloc.short ? [short] : bloc.name.length <= SHORT_NAME ? [whole] : []) : column ? [bloc.short ? short : whole] : [whole, ...(bloc.short ? [short] : [])];
    texts.some((text) => ALONG.some((share) => tryAt(bloc.id, text, spotFor(plan, seats, share, bracket))));
  }
  return { labels: placed, left, right };
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function boxOf({ x, y, dx, dy, align }: LabelSpot, text: string, unit: number): Box {
  const size = estimateTextWidth(text);
  const left = x * unit + dx - (align === "start" ? 0 : align === "end" ? size : size / 2);
  const middle = y * unit + dy;
  return { left, right: left + size, top: middle - CHART_TEXT.line / 2, bottom: middle + CHART_TEXT.line / 2 };
}

type Span = readonly [from: number, to: number];

function spotFor({ hollow, width, height }: Seating, seats: Seating["seats"], share: number, bracket?: Span): LabelSpot {
  const [first, last] = [seats[0], seats[seats.length - 1]];
  if (!hollow) return { x: round2(first.x + (last.x - first.x) * share), y: height, dx: 0, dy: CHART_TEXT.line / 2 + 4, align: "center" };
  const turn = (first.angle + (last.angle - first.angle) * share) * (Math.PI / 180);
  const [out, up] = [Math.sin(turn), Math.cos(turn)];
  // A name under the bracket would be struck through, so it stands outside it.
  const at = turn / Math.PI + 0.5;
  const reach = width / 2 + (bracket && at >= bracket[0] && at <= bracket[1] ? TICK : 0);
  return {
    x: round2(hollow.cx + out * reach),
    y: round2(hollow.cy - up * reach),
    dx: Math.round(out * 6),
    dy: -Math.round(up * (6 + CHART_TEXT.line / 2)),
    align: Math.abs(out) < 0.05 ? "center" : out < 0 ? "end" : "start",
  };
}

/** Pixels one seat may take at most, so that a small chamber does not become a poster. */
export const SEAT_MAX = 34;
const BETWEEN = 48;

/** Room the total and the word under it take inside an arc, in pixels, from its centre to a corner. */
const TOTAL_REACH = 38;

export interface ChamberPlan {
  plan: Seating;
  /** Whether the total has room inside the arc. Where it has none, it stands beside the chamber's name. */
  totalInside: Record<"narrow" | "wide", boolean>;
  narrow: BlocLabels;
  wide: BlocLabels;
}

/**
 * Sizes chambers together: one seat has the same size in all of them, stacked
 * or side by side, so a larger chamber looks larger. With `columns` each stands
 * in a figure of its own, and none shares its width with another.
 */
export function planChambers(chambers: readonly { total: number; blocs: readonly Bloc[]; majorityText: string; noMajority?: boolean; bracket?: Span }[], form: SeatForm, columns = false): ChamberPlan[] {
  const plans = chambers.map(({ total, noMajority }): Seating => ({ ...seating(total, form), ...(noMajority ? { majority: null } : null) }));
  const widest = Math.max(...plans.map(({ width }) => width));
  const together = plans.reduce((sum, { width }) => sum + width, 0);
  const cap = (unit: number) => Math.min(SEAT_MAX, Math.max(1, unit));
  const side = columns ? COLUMN_SIDE : SIDE;
  const narrow = cap((LAYOUT_WIDTH.narrow - 2 * side.narrow) / widest);
  const stacked = (LAYOUT_WIDTH.wide - 2 * side.wide) / widest;
  const beside = (LAYOUT_WIDTH.roomy - BETWEEN * (plans.length - 1) - 2 * SIDE.wide * plans.length) / together;
  const wide = cap(plans.length > 1 && !columns ? Math.min(stacked, beside) : stacked);
  const named = plans.map((plan, i) => {
    const { blocs, majorityText, bracket } = chambers[i];
    return {
      narrow: placeBlocLabels(plan, blocs, { layout: "narrow", unit: narrow, majorityText, column: columns, bracket }),
      wide: placeBlocLabels(plan, blocs, { layout: "wide", unit: wide, majorityText, column: columns, bracket }),
    };
  });
  // The names rarely need all the room set aside for them, and the drawing takes the rest.
  const reserved = (layout: "narrow" | "wide") => Math.max(...named.map((labels) => labels[layout].left)) + Math.max(...named.map((labels) => labels[layout].right));
  const drawnNarrow = cap((LAYOUT_WIDTH.narrow - reserved("narrow")) / widest);
  const stackedWide = (LAYOUT_WIDTH.wide - reserved("wide")) / widest;
  const besideWide = (LAYOUT_WIDTH.roomy - BETWEEN * (plans.length - 1) - named.reduce((sum, labels) => sum + labels.wide.left + labels.wide.right, 0)) / together;
  const drawnWide = cap(plans.length > 1 ? Math.min(stackedWide, besideWide) : stackedWide);
  return plans.map((plan, i) => {
    // A column may be too small to hold the total, and the totals of a comparison stand alike.
    const inside = (unit: number) => !columns && plan.hollow !== null && (plan.hollow.radius - (plan.majority ? TICK : 0)) * unit >= TOTAL_REACH;
    return { plan, totalInside: { narrow: inside(drawnNarrow), wide: inside(drawnWide) }, ...named[i] };
  });
}
