import { absoluteMajorityThreshold } from "@/lib/legislatures/majority";
import { round2 } from "./measure";

export interface HemicycleSeat {
  x: number;
  y: number;
  /** 0 is the innermost row. */
  row: number;
}

export interface HemicycleLayout {
  /** In reading order, left to right across the arc. Fill parties in this order. */
  seats: HemicycleSeat[];
  /** Drawing size, in seat widths. Use as the viewBox of a text-free svg. */
  width: number;
  height: number;
  /** Seat radius, in seat widths. The same for every chamber. */
  seatRadius: number;
  /**
   * Where an absolute majority is complete, counted from the left: the line
   * follows the last seat needed. It runs between seats, never through one.
   */
  majority: { threshold: number; d: string; top: { x: number; y: number } } | null;
}

const SEAT_RADIUS = 0.42;
const EDGE = 0.5;

/**
 * Seats a chamber in concentric rows. One seat is always one unit wide with
 * one unit between rows, so chambers drawn at the same pixels per unit are
 * comparable by eye: 650 seats look bigger than 99.
 */
export function hemicycleLayout(total: number): HemicycleLayout {
  if (!Number.isSafeInteger(total) || total < 1) {
    throw new RangeError(`A chamber needs a whole number of seats, got ${total}`);
  }
  const { radii, counts } = rowsFor(total);
  const outer = radii[radii.length - 1];
  const cx = outer + EDGE;
  const cy = outer + EDGE;
  const placed = counts.flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => {
      const angle = count === 1 ? Math.PI / 2 : Math.PI * (1 - i / (count - 1));
      return { row, angle, x: round2(cx + Math.cos(angle) * radii[row]), y: round2(cy - Math.sin(angle) * radii[row]) };
    }),
  );
  placed.sort((a, b) => b.angle - a.angle || a.row - b.row);

  const threshold = absoluteMajorityThreshold(total) as number;
  let majority: HemicycleLayout["majority"] = null;
  if (total > 1) {
    const before = placed.slice(0, threshold);
    const after = placed.slice(threshold);
    // In each row, halfway between its last seat before the line and its first after.
    const angles = radii.map((_, row) => {
      const left = before.filter((seat) => seat.row === row).at(-1);
      const right = after.find((seat) => seat.row === row);
      const pitch = Math.PI / Math.max(1, counts[row] - 1);
      if (left && right) return (left.angle + right.angle) / 2;
      return left ? left.angle - pitch / 2 : (right as { angle: number }).angle + pitch / 2;
    });
    const point = (radius: number, angle: number) => ({
      x: round2(cx + Math.cos(angle) * radius),
      y: round2(cy - Math.sin(angle) * radius),
    });
    const line = radii.flatMap((radius, row) => [
      point(radius - 0.5, angles[row]),
      point(radius + 0.5, angles[row]),
    ]);
    majority = {
      threshold,
      d: line.map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(""),
      top: line[line.length - 1],
    };
  }
  return {
    seats: placed.map(({ x, y, row }) => ({ x, y, row })),
    width: round2(outer * 2 + EDGE * 2),
    height: round2(outer + EDGE * 2),
    seatRadius: SEAT_RADIUS,
    majority,
  };
}

/** Closest two seats in a row may sit, centre to centre. */
const MIN_PITCH = 0.9;

/** Rows one unit apart, holding seats in proportion to their length, at a pitch of about one unit. */
function rowsFor(total: number): { radii: number[]; counts: number[] } {
  let rows = Math.max(1, Math.round(Math.sqrt(total / (Math.PI * 1.25))));
  // A half circle of radius r holds pi * r + 1 seats at pitch 1; solve for the innermost radius.
  const innerFor = (depth: number) => ((total - depth) / Math.PI - (depth * (depth - 1)) / 2) / depth;
  while (rows > 1 && innerFor(rows) < 0.6) rows -= 1;
  // Rounding to whole seats can crowd a row, so open the arc until none is.
  for (let inner = Math.max(0, innerFor(rows)); ; inner += 0.02) {
    const radii = Array.from({ length: rows }, (_, i) => inner + i);
    const counts = shareSeats(total, radii);
    const roomy = radii.every(
      (radius, i) => counts[i] < 2 || 2 * radius * Math.sin(Math.PI / (2 * (counts[i] - 1))) >= MIN_PITCH,
    );
    if (roomy) return { radii, counts };
  }
}

function shareSeats(total: number, radii: readonly number[]): number[] {
  const length = radii.reduce((sum, radius) => sum + radius, 0) || 1;
  const exact = radii.map((radius) => ((total - radii.length) * radius) / length + 1);
  const counts = exact.map(Math.floor);
  const byRemainder = exact
    .map((value, i) => ({ i, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || b.i - a.i);
  let left = total - counts.reduce((sum, count) => sum + count, 0);
  for (let k = 0; left > 0; k = (k + 1) % radii.length, left -= 1) counts[byRemainder[k].i] += 1;
  return counts;
}
