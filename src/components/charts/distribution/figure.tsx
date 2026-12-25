import Link from "next/link";
import type { ReactNode } from "react";

import { formatChartValue, linearScale, type LinearScale, type ValueFormat } from "@/lib/charts";

/** A publisher's scale with its own numbers, drawn from its low number unless `fromHigh`. */
export interface NativeScale {
  low: number;
  high: number;
  /**
   * The publisher gives its low number to the most of what is measured, as Freedom House rates the freest 1. The scale is then
   * drawn from its high number to its low one, so that further along means more of it, as on the measures beside it.
   */
  fromHigh?: boolean;
  /** What each end stands for, in the publisher's terms, such as "less free". */
  lowMeans?: string;
  highMeans?: string;
  ticks?: readonly number[];
  format?: ValueFormat;
}

/**
 * The publisher's full range as a scale. It widens when a value or an interval
 * runs past the nominal ends, as some World Bank intervals do.
 */
export function nativeScale({ low, high, fromHigh, ticks, format }: Omit<NativeScale, "lowMeans" | "highMeans" | "ticks"> & { ticks?: number | readonly number[] }, values: readonly number[], axis?: "x" | "y"): LinearScale {
  const [least, most] = [Math.min(low, ...values), Math.max(high, ...values)];
  return linearScale({ domain: fromHigh ? [most, least] : [least, most], axis, ticks: ticks ?? 5, format: tickFormat(format) });
}

/** Both ends of a publisher's scale in the order they are drawn, with what each stands for. */
export function scaleEnds({ low, high, fromHigh, lowMeans, highMeans }: NativeScale): readonly [{ at: number; means?: string }, { at: number; means?: string }] {
  const ends = [{ at: low, means: lowMeans }, { at: high, means: highMeans }] as const;
  return fromHigh ? [ends[1], ends[0]] : ends;
}

/**
 * Numbers on an axis, as short as they are stored: 0, 0.25, 0.5. The fixed
 * decimals of a value format belong to the values.
 */
export function tickFormat(format?: ValueFormat): ValueFormat {
  return { ...format, digits: undefined, signed: false };
}

/** The first cell of a table row. Links live here, so the drawing stays one tab stop. */
export function nameCell({ label, href }: { label: string; href?: string }): ReactNode {
  return href ? <Link href={href} prefetch={false}>{label}</Link> : label;
}

export const intervalText = ({ low, high }: { low: number; high: number }, format?: ValueFormat) =>
  `${formatChartValue(low, format)} to ${formatChartValue(high, format)}`;

/** The caller's notes followed by the form's own, or nothing. */
export function figureNotes(notes: ReactNode, ...limits: (ReactNode | false | undefined)[]): ReactNode {
  const stated = limits.filter(Boolean);
  if (!notes && stated.length === 0) return undefined;
  return (
    <>
      {notes}
      {stated.map((limit, i) => <p key={i}>{limit}</p>)}
    </>
  );
}
