import { CHART_TEXT, chartDateInterval, estimateTextWidth, round2, type ChartDate } from "@/lib/charts";

export interface OfficeHolder {
  id: string;
  name: string;
  office?: string;
  /** The country, when the chart covers several. */
  place?: string;
  /** As recorded: a day, a month or only a year. null when the record has no start date. */
  start: ChartDate | null;
  selected?: boolean;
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
  if (precision === "month") return years === 0 ? `about ${plural(most, "month")}` : `about ${plural(years, "year")}`;
  return [years > 0 ? plural(years, "year") : "", months > 0 ? plural(months, "month") : ""].filter(Boolean).join(", ");
}

export interface Stem {
  key: string;
  label: string;
  /** Plot units. Stems hang from the top, longest at the left. */
  x: number;
  y: number;
}

export interface StemLabel {
  key: string;
  /** Pixel centre of the label's first line. */
  top: number;
  lines: number;
}

export interface SelectedLabel {
  /** Pixels from the stem to the start of the text; negative when it must end inside the plot. */
  dx: number;
  /** Pixel centre. */
  y: number;
  /** Half its height: a name wider than the plot wraps. */
  half: number;
}

export interface StemLayout {
  labels: StemLabel[];
  selected: SelectedLabel | null;
  /** Pixels the labels reach below the plot. */
  spare: number;
}

const GAP = 4;
/** From the last named stem to its label, in pixels. */
export const STEM_LEAD = 18;

/**
 * Names for the longest `named` stems, stacked in the open corner that
 * shorter stems leave under them, and one for the selected stem. Labels only
 * ever move down, so none can touch a stem.
 */
export function layoutStems(stems: readonly Stem[], options: { named: number; selected?: string; width: number; height: number }): StemLayout {
  const { width, height } = options;
  const named = stems.slice(0, options.named);
  const px = (y: number) => (y / 100) * height;
  const columnLeft = named.length > 0 ? (named[named.length - 1].x / 100) * width + STEM_LEAD : 0;
  const room = width - columnLeft;
  const boxes = named.map((stem) => {
    const size = estimateTextWidth(stem.label);
    return { stem, size: Math.min(size, room), lines: Math.max(1, Math.ceil((size * 1.05) / room)) };
  });

  let selected: SelectedLabel | null = null;
  // Clear of the first stem that has no name of its own.
  let floor = stems.length > named.length ? px(stems[named.length].y) + GAP : 0;
  const mine = stems.slice(options.named).find(({ key }) => key === options.selected);
  if (mine) {
    const size = estimateTextWidth(mine.label) * 1.1;
    const at = (mine.x / 100) * width;
    const left = Math.max(0, Math.min(at, width - size));
    const right = left + size;
    const half = (Math.ceil(size / width) * CHART_TEXT.line) / 2;
    // Text that starts left of its stem passes under longer ones and must clear the longest of them.
    const longest = Math.max(...stems.filter(({ x }) => (x / 100) * width >= left - GAP && (x / 100) * width <= right).map(({ y }) => px(y)));
    const y = round2(Math.max(px(mine.y) + 26, longest + GAP) + half);
    selected = { dx: Math.ceil(left - at), y, half };
    if (left < columnLeft + Math.max(0, ...boxes.map(({ size: wide }) => wide)) + GAP) floor = Math.max(floor, y + half + GAP);
  }

  let bottom = floor;
  const labels = [...boxes].reverse().map(({ stem, lines }) => {
    const top = Math.max(px(stem.y), bottom + CHART_TEXT.line / 2);
    bottom = top + (lines - 0.5) * CHART_TEXT.line;
    return { key: stem.key, top: round2(top), lines };
  });
  return { labels: labels.reverse(), selected, spare: Math.max(0, Math.ceil(Math.max(bottom, selected ? selected.y + selected.half : 0) - height)) };
}
