import type { ReactNode } from "react";

import { CHART_TEXT, chartDateInterval, estimateTextWidth, type ChartDate } from "@/lib/charts";
import { plural } from "@/lib/text/plural";

export interface OfficeHolder {
  id: string;
  name: string;
  office?: string;
  /** The country, when the chart covers several. */
  place?: string;
  /** As recorded: a day, a month or only a year. null when the record has no start date. */
  start: ChartDate | null;
  selected?: boolean;
  /** A portrait at the start of the row, for a list of a few people. Give it to every one of them. */
  portrait?: ReactNode;
  /** One or two short lines under the office: a party, a birthday. */
  more?: ReactNode;
}

export type DatedHolder = OfficeHolder & { start: ChartDate };

/**
 * Longest in office first, or as given where the order says something of its
 * own, such as the order of two posts. People without a start date, or with one
 * after `asOf`, stay off the axis.
 */
export function sortHolders(people: readonly OfficeHolder[], asOf: string, order: "longest" | "given" = "longest"): { dated: DatedHolder[]; undated: OfficeHolder[]; upcoming: DatedHolder[] } {
  const now = chartDateInterval(asOf).start;
  const known = people.filter((person): person is DatedHolder => person.start !== null);
  const startOf = ({ start }: DatedHolder) => chartDateInterval(start).start;
  return {
    dated: known.filter((person) => startOf(person) <= now).sort((a, b) => (order === "given" ? 0 : startOf(a) - startOf(b) || a.name.localeCompare(b.name, "en"))),
    undated: people.filter(({ start }) => start === null),
    upcoming: known.filter((person) => startOf(person) > now),
  };
}

function monthsBetween(start: number, end: number): number {
  const [from, to] = [new Date(start), new Date(end)];
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  return Math.max(0, to.getUTCDate() < from.getUTCDate() ? months - 1 : months);
}

/**
 * Completed time in office in words, no finer than the record allows: a start
 * known only to the year gives a range of years.
 */
export function timeInOffice(start: ChartDate, asOf: string): string {
  const { start: first, end, precision } = chartDateInterval(start);
  const now = chartDateInterval(asOf).start;
  const most = monthsBetween(first, now);
  if (precision === "year") {
    const [least, longest] = [Math.floor(monthsBetween(Math.min(end, now), now) / 12), Math.floor(most / 12)];
    if (longest === 0) return "less than a year";
    return least === longest ? plural(longest, "year") : `${least} to ${plural(longest, "year")}`;
  }
  if (most === 0) return "less than a month";
  const [years, months] = [Math.floor(most / 12), most % 12];
  const text = [years > 0 ? plural(years, "year") : "", months > 0 ? plural(months, "month") : ""].filter(Boolean).join(", ");
  return precision === "month" ? `about ${text}` : text;
}

export interface YearPile {
  id: string;
  /** Year they took office. */
  year: number;
  /** Place in that year's pile, 0 at the bottom. */
  row: number;
}

/** One pile per year of taking office, whoever started first at the bottom. */
export function pileByYear(dated: readonly DatedHolder[]): { piles: YearPile[]; tallest: number } {
  const heights = new Map<number, number>();
  const piles = dated.map(({ id, start }) => {
    const year = new Date(chartDateInterval(start).start).getUTCFullYear();
    const row = heights.get(year) ?? 0;
    heights.set(year, row + 1);
    return { id, year, row };
  });
  return { piles, tallest: Math.max(0, ...heights.values()) };
}

export interface Callout {
  key: string;
  label: string;
  /** Plot units. */
  at: number;
}

export interface PlacedCallout extends Callout {
  /** From the foot of the plot to the foot of the name, in pixels. */
  bottom: number;
  align: "start" | "end";
}

/** From a pointer to its name, in pixels. */
export const CALLOUT_GAP = 6;
/** Between a name and what stands under it. */
const CALLOUT_LIFT = 6;

/**
 * Names over piles, each just above its own dot and beside the pointer that
 * runs down to it. A name stands clear of every pile and every other name it
 * passes over, and they are placed from the right, so no pointer runs through
 * one. The `subject` of the figure, when it is not one of them, stands over the
 * rest. A name is left out where it would stand higher than a staircase of them
 * all, run into the subject's pointer, or leave a plot `width` pixels wide: it
 * is still in the readings and the table.
 */
export function placeCallouts(callouts: readonly Callout[], width: number, piles: readonly { at: number; top: number }[] = [], subject?: Callout): { top: number; labels: PlacedCallout[] } {
  const x = (at: number) => (at / 100) * width;
  const labels: PlacedCallout[] = [];
  const spans: { from: number; to: number; top: number }[] = [];
  const place = (callout: Callout, align: "start" | "end", least = 0) => {
    const reach = CALLOUT_GAP + estimateTextWidth(callout.label);
    const [from, to] = align === "start" ? [x(callout.at), x(callout.at) + reach] : [x(callout.at) - reach, x(callout.at)];
    const under = [...piles.filter(({ at }) => x(at) >= from - 1 && x(at) <= to).map(({ top }) => top), ...spans.filter((span) => span.from <= to && span.to >= from).map(({ top }) => top)];
    const bottom = Math.max(least, ...under) + CALLOUT_LIFT;
    if (callout !== subject && bottom > callouts.length * (CHART_TEXT.line + CALLOUT_LIFT)) return;
    spans.push({ from, to, top: bottom + CHART_TEXT.line });
    labels.push({ ...callout, align, bottom });
  };
  const limit = subject ? x(subject.at) - CALLOUT_GAP : width;
  for (const callout of [...callouts].sort((a, b) => b.at - a.at)) {
    if (x(callout.at) + CALLOUT_GAP + estimateTextWidth(callout.label) <= limit) place(callout, "start");
  }
  if (subject) place(subject, subject.at > 50 ? "end" : "start", Math.max(0, ...spans.map(({ top }) => top)));
  return { top: Math.max(0, ...spans.map(({ top }) => top)), labels };
}
