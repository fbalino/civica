import type { ReactNode } from "react";

import { chartDateInterval, estimateTextWidth, type ChartDate } from "@/lib/charts";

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

/** Longest in office first. People without a start date, or with one after `asOf`, stay off the axis. */
export function sortHolders(people: readonly OfficeHolder[], asOf: string): { dated: DatedHolder[]; undated: OfficeHolder[]; upcoming: DatedHolder[] } {
  const now = chartDateInterval(asOf).start;
  const known = people.filter((person): person is DatedHolder => person.start !== null);
  const startOf = ({ start }: DatedHolder) => chartDateInterval(start).start;
  return {
    dated: known.filter((person) => startOf(person) <= now).sort((a, b) => startOf(a) - startOf(b) || a.name.localeCompare(b.name, "en")),
    undated: people.filter(({ start }) => start === null),
    upcoming: known.filter((person) => startOf(person) > now),
  };
}

function monthsBetween(start: number, end: number): number {
  const [from, to] = [new Date(start), new Date(end)];
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  return Math.max(0, to.getUTCDate() < from.getUTCDate() ? months - 1 : months);
}

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"}`;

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
  /** 0 is the top line. */
  line: number;
  align: "start" | "end";
}

/** From a pointer to its name, in pixels. */
export const CALLOUT_GAP = 6;

/**
 * Names over a pile, one to a line, each beside the pointer that runs down to
 * its dot. The leftmost stands highest, so every pointer passes left of the
 * names under it. The `subject` of the figure, when it is not one of them,
 * takes the top line. A name that would run into the subject's pointer or out
 * of a plot `width` pixels wide is left out: it is still in the readings and
 * the table.
 */
export function placeCallouts(callouts: readonly Callout[], width: number, subject?: Callout): { lines: number; labels: PlacedCallout[] } {
  const x = ({ at }: Callout) => (at / 100) * width;
  const limit = subject ? x(subject) - CALLOUT_GAP : width;
  const fitting = [...callouts].sort((a, b) => a.at - b.at).filter((callout) => x(callout) + CALLOUT_GAP + estimateTextWidth(callout.label) <= limit);
  const top = subject ? [{ ...subject, align: subject.at > 50 ? ("end" as const) : ("start" as const) }] : [];
  const labels = [...top, ...fitting.map((callout) => ({ ...callout, align: "start" as const }))].map((callout, line) => ({ ...callout, line }));
  return { lines: labels.length, labels };
}
