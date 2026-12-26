"use client";

/*
 * A client component only so that the dots cross to the browser once: the
 * server draws them into the HTML, and what React receives beside it is the
 * count of seats in each color.
 */
import type { CSSProperties } from "react";

import { hemicycleLayout, needsEdge } from "@/lib/charts";
import type { BandBloc } from "./band";

/** The arc appears in this many steps, from the first seat to the last. */
const STEPS = 24;

/** Dots along one path, each a line too short to see with round ends. Hundredths of a seat, each from the one before. */
function dots(seats: readonly { x: number; y: number }[]): string {
  const at = seats.map(({ x, y }) => [Math.round(x * 100), Math.round(y * 100)] as const);
  return at.map(([x, y], i) => `${i === 0 ? `M${x} ${y}` : `m${x - at[i - 1][0] - 1} ${y - at[i - 1][1]}`}h1`).join("");
}

/** Every seat of one chamber as a dot, very large, for the band behind a country's name. */
export function SeatPoster({ blocs, whole }: { blocs: readonly BandBloc[]; whole?: true }) {
  const total = blocs.reduce((sum, { seats }) => sum + seats, 0);
  const layout = hemicycleLayout(total);
  const step = (i: number) => Math.floor((i * STEPS) / total);
  const before = (bloc: number) => blocs.slice(0, bloc).reduce((sum, { seats }) => sum + seats, 0);
  /** The seats of one bloc that appear together: a run of one step. */
  const stepsOf = (first: number, seats: number) =>
    [...new Set(Array.from({ length: seats }, (_, i) => step(first + i)))].map((at) => ({
      at,
      d: dots(layout.seats.slice(first, first + seats).filter((_, i) => step(first + i) === at)),
    }));
  return (
    <div className="seat-poster" data-whole={whole ? "" : undefined} style={{ "--across": layout.width, "--high": layout.height } as CSSProperties}>
      <svg viewBox={`0 0 ${Math.round(layout.width * 100)} ${Math.round(layout.height * 100)}`} aria-hidden="true" focusable="false">
        {blocs.map(({ seats, color }, bloc) => (
          <g key={bloc} data-gray={color ? undefined : ""} data-edge={color && needsEdge(color) ? "" : undefined} style={color ? ({ "--chart-mark": color } as CSSProperties) : undefined}>
            {stepsOf(before(bloc), seats).map(({ at, d }) => <path key={at} d={d} style={{ "--at": at / STEPS } as CSSProperties} />)}
          </g>
        ))}
      </svg>
    </div>
  );
}
