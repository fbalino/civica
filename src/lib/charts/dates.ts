/** A year (2024 or "2024"), a month ("2024-06") or a day ("2024-06-09"). */
export type ChartDate = number | string;

export interface ChartDateInterval {
  /** First millisecond, UTC. */
  start: number;
  /** First millisecond after the interval, UTC. */
  end: number;
  precision: "year" | "month" | "day";
  isoStart: string;
}

const CHART_DATE = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/;

/** UTC midnight. Date.UTC alone would read years 0 to 99 as 1900 to 1999. */
function utc(year: number, month: number, day: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date.getTime();
}

/** The stretch of time a recorded date covers, at the precision it was recorded. */
export function chartDateInterval(value: ChartDate): ChartDateInterval {
  const match = CHART_DATE.exec(typeof value === "number" ? String(value).padStart(4, "0") : value);
  if (!match) throw new RangeError(`Not a chart date: ${value}`);
  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) - 1 : 0;
  const day = match[3] ? Number(match[3]) : 1;
  const start = utc(year, month, day);
  const parsed = new Date(start);
  if (parsed.getUTCMonth() !== month || parsed.getUTCDate() !== day) {
    throw new RangeError(`Not a real date: ${value}`);
  }
  const precision = match[3] ? "day" : match[2] ? "month" : "year";
  const end =
    precision === "day"
      ? utc(year, month, day + 1)
      : precision === "month"
        ? utc(year, month + 1, 1)
        : utc(year + 1, 0, 1);
  return { start, end, precision, isoStart: parsed.toISOString().slice(0, 10) };
}
