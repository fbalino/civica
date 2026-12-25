import { chartDateInterval, type ChartDate } from "./dates";
import { formatChartDate, formatChartValue, type ValueFormat } from "./format";
import { round2 } from "./measure";

export interface Tick {
  /** Position in plot units, 0 to 100. */
  at: number;
  label: string;
}

/** What an axis, a grid or a plot needs from any scale. */
export interface TickedScale {
  readonly ticks: readonly Tick[];
}

/** Which way the scale runs: "x" grows rightwards, "y" grows upwards. */
export type ScaleAxis = "x" | "y";

const place = (fraction: number, axis: ScaleAxis) =>
  round2((axis === "y" ? 1 - fraction : fraction) * 100);

/** Round numbers inside [min, max]: steps of 1, 2, 2.5 or 5 times a power of ten. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) throw new RangeError("Tick range must be finite");
  if (min === max) return [min];
  const [low, high] = min < max ? [min, max] : [max, min];
  const step = niceStep((high - low) / Math.max(1, count));
  const ticks: number[] = [];
  for (let k = Math.ceil(low / step - 1e-9); k * step <= high + step * 1e-9; k += 1) {
    ticks.push(Number((k * step).toPrecision(12)));
  }
  return ticks;
}

function niceStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(rough));
  const ratio = rough / power;
  const factor = [1, 2, 2.5, 5, 10].find((candidate) => ratio <= candidate + 1e-9) ?? 10;
  return Number((factor * power).toPrecision(12));
}

function decimalsOf(values: readonly number[]): number {
  return Math.max(0, ...values.map((value) => (String(value).split(".")[1] ?? "").length));
}

export interface LinearScale extends TickedScale {
  (value: number): number;
  readonly domain: readonly [number, number];
}

export interface LinearScaleOptions {
  /** [low, high]. Use the publisher's full published range for an index. */
  domain: readonly [number, number];
  axis?: ScaleAxis;
  /** Exact tick values, or roughly how many. Default 5. */
  ticks?: number | readonly number[];
  /** Widen the domain to round numbers. For open-ended measures such as population. */
  nice?: boolean;
  format?: ValueFormat;
}

export function linearScale(options: LinearScaleOptions): LinearScale {
  const { axis = "x", ticks = 5, nice = false, format } = options;
  let [low, high] = options.domain;
  if (!Number.isFinite(low) || !Number.isFinite(high) || low === high) {
    throw new RangeError(`A linear scale needs two different finite ends, got ${low} and ${high}`);
  }
  if (nice && typeof ticks === "number") {
    const step = niceStep(Math.abs(high - low) / ticks);
    low = Number((Math.floor(low / step + 1e-9) * step).toPrecision(12));
    high = Number((Math.ceil(high / step - 1e-9) * step).toPrecision(12));
  }
  const at = (value: number) => {
    if (!Number.isFinite(value)) throw new RangeError("A missing value has no position; leave a gap");
    return place((value - low) / (high - low), axis);
  };
  const values = typeof ticks === "number" ? niceTicks(low, high, ticks) : ticks;
  const compact = Math.max(...values.map(Math.abs)) >= 10_000;
  const labelFormat: ValueFormat = {
    ...(compact ? { compact } : { digits: decimalsOf(values) }),
    ...format,
  };
  return Object.assign(at, {
    domain: [low, high] as const,
    ticks: values.map((value) => ({ at: at(value), label: formatChartValue(value, labelFormat) })),
  });
}

export interface TimeScale extends TickedScale {
  /** Position of the start of a recorded date. */
  (value: ChartDate): number;
  /** Where a recorded date begins and ends. A month or a year is a stretch, not a point. */
  span(value: ChartDate): { from: number; to: number; precision: "year" | "month" | "day" };
}

export interface TimeScaleOptions {
  /** The axis runs from the start of the first date to the start of the second. */
  domain: readonly [ChartDate, ChartDate];
  axis?: ScaleAxis;
  /** Roughly how many ticks, or the exact dates to mark. Default 6. */
  ticks?: number | readonly ChartDate[];
}

const YEAR_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500];
const MONTH_STEPS = [1, 2, 3, 6];

function timeTicks(start: number, end: number, count: number): ChartDate[] {
  const first = new Date(start);
  const last = new Date(end);
  const years = last.getUTCFullYear() - first.getUTCFullYear();
  const dates: ChartDate[] = [];
  if (years >= 3) {
    const step = YEAR_STEPS.find((candidate) => years / candidate <= count) ?? 1000;
    for (let y = Math.ceil(first.getUTCFullYear() / step) * step; y <= last.getUTCFullYear(); y += step) {
      dates.push(y);
    }
  } else {
    const from = first.getUTCFullYear() * 12 + first.getUTCMonth();
    const to = last.getUTCFullYear() * 12 + last.getUTCMonth();
    const step = MONTH_STEPS.find((candidate) => (to - from) / candidate <= count) ?? 12;
    for (let m = Math.ceil(from / step) * step; m <= to; m += step) {
      dates.push(`${String(Math.floor(m / 12)).padStart(4, "0")}-${String((m % 12) + 1).padStart(2, "0")}`);
    }
  }
  return dates.filter((date) => {
    const at = chartDateInterval(date).start;
    return at >= start && at <= end;
  });
}

const MONTH_NAMES = /^(\p{L}{3})\p{L}*/u;

export function timeScale(options: TimeScaleOptions): TimeScale {
  const { axis = "x", ticks = 6 } = options;
  const start = chartDateInterval(options.domain[0]).start;
  const end = chartDateInterval(options.domain[1]).start;
  if (end <= start) throw new RangeError("A time scale must end after it starts");
  const position = (ms: number) => place((ms - start) / (end - start), axis);
  const at = (value: ChartDate) => position(chartDateInterval(value).start);
  const dates = typeof ticks === "number" ? timeTicks(start, end, ticks) : ticks;
  return Object.assign(at, {
    ticks: dates.map((date) => ({
      at: at(date),
      label: formatChartDate(date).replace(MONTH_NAMES, "$1"),
    })),
    span(value: ChartDate) {
      const interval = chartDateInterval(value);
      return { from: position(interval.start), to: position(interval.end), precision: interval.precision };
    },
  });
}

export interface BandScale extends TickedScale {
  /** Centre of the category's band. */
  (key: string): number;
  /** The band itself, for bars. */
  band(key: string): { from: number; to: number };
}

export interface BandScaleOptions {
  /** Categories in display order. */
  domain: readonly string[];
  /** Share of each step left empty between bands, 0 to 1. Default 0.3. */
  gap?: number;
  label?: (key: string) => string;
}

/** Equal bands, first category at the left of an x axis or the top of a y axis. */
export function bandScale({ domain, gap = 0.3, label = (key) => key }: BandScaleOptions): BandScale {
  const index = new Map(domain.map((key, i) => [key, i]));
  if (index.size !== domain.length) throw new RangeError("Band categories must be unique");
  const step = 100 / Math.max(1, domain.length);
  const slot = (key: string) => {
    const i = index.get(key);
    if (i === undefined) throw new RangeError(`Unknown band category: ${key}`);
    return i;
  };
  const at = (key: string) => round2((slot(key) + 0.5) * step);
  return Object.assign(at, {
    ticks: domain.map((key) => ({ at: at(key), label: label(key) })),
    band(key: string) {
      const from = slot(key) * step;
      return { from: round2(from + (step * gap) / 2), to: round2(from + step - (step * gap) / 2) };
    },
  });
}
