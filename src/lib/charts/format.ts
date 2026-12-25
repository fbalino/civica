import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import { chartDateInterval, type ChartDate } from "./dates";

export interface ValueFormat {
  /** Fixed decimals. Omit to print the value as stored, to at most 3. */
  digits?: number;
  /** Most decimals to print when `digits` is not set. Default 3, or 1 with `compact`. */
  maxDigits?: number;
  /** Printed after the number: "%" is attached, words get a space. */
  unit?: string;
  /** 45,418,096 as 45.4M. For axes and tight labels, never for tables. */
  compact?: boolean;
  /** Print + on positive numbers, for changes. */
  signed?: boolean;
  /** The number is a year: 1991, not 1,991. */
  year?: boolean;
}

/** A number as readers see it, with a true minus sign. */
export function formatChartValue(value: number, format: ValueFormat = {}): string {
  const { digits, maxDigits, unit, compact = false, signed = false, year = false } = format;
  const text = formatPublicNumber(value, {
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits ?? maxDigits ?? (compact ? 1 : 3),
    signDisplay: signed ? "exceptZero" : "negative",
    useGrouping: !year,
  }).replace("-", "−");
  if (!unit) return text;
  return unit === "%" ? `${text}%` : `${text} ${unit}`;
}

/** "1994", "August 2026" or "August 13, 2026": never more precise than the record. */
export function formatChartDate(value: ChartDate): string {
  const { precision, isoStart } = chartDateInterval(value);
  if (precision === "year") return isoStart.slice(0, 4);
  return formatPublicDate(
    isoStart,
    precision === "month"
      ? { year: "numeric", month: "long" }
      : { year: "numeric", month: "long", day: "numeric" },
  );
}
