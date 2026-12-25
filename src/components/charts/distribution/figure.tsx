import Link from "next/link";
import type { ReactNode } from "react";

import type { ChartFigureProps } from "@/components/charts";
import { formatChartValue, linearScale, type LinearScale, type ValueFormat } from "@/lib/charts";

/** What the caller writes for every form. The form adds marks, key, limits and table. */
export interface FigureText {
  id?: string;
  /** The finding, as a sentence. */
  title: string;
  headingLevel?: ChartFigureProps["headingLevel"];
  description: ReactNode;
  /** Publisher, release and terms, with the caller's own provenance marks. */
  source: ReactNode;
  /** Extra paragraphs, before the limits the form states by itself. */
  notes?: ReactNode;
}

/** A publisher's scale, drawn left to right from its low number and never flipped. */
export interface NativeScale {
  low: number;
  high: number;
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
export function nativeScale({ low, high, ticks, format }: NativeScale, values: readonly number[]): LinearScale {
  return linearScale({ domain: [Math.min(low, ...values), Math.max(high, ...values)], ticks: ticks ?? 5, format: tickFormat(format) });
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
  return href ? <Link href={href}>{label}</Link> : label;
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
