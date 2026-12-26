import { plural } from "@/lib/text/plural";

/**
 * Whether a recorded future election date is still ahead, judged against the
 * day the page is rendered. The audited release labels every row relative to
 * its own audit date, so a "future" row becomes a past date as time moves on;
 * that label alone must never decide what a reader is told.
 */

export const DATE_PASSED_LABEL = "Date passed, result not yet recorded";
export const DUE_NO_RESULT_LABEL = "Due, result not yet recorded";

export interface PassedVoteDate {
  date: string;
  about?: string | null;
  when?: string;
}

/**
 * True when only the year of a vote is known and that year has not ended.
 * Of a year alone nobody can say that the day has passed.
 */
export function isYearOnlyDue(
  { date, about, when }: PassedVoteDate,
  today?: string,
): boolean {
  if (date.length !== 4) return false;
  if (about !== undefined ? about !== null : when !== undefined && when !== date) {
    return false;
  }
  return today ? date >= today.slice(0, 4) : true;
}

/** Remark on one passed or due vote without a result on record. */
export function passedVoteRemark(entry: PassedVoteDate, today?: string): string {
  return isYearOnlyDue(entry, today)
    ? "due in that year, no result on record yet"
    : "date passed, no result on record yet";
}

/** Row heading for passed or due votes on /compare. */
export function passedVotesHeading(
  entries: readonly PassedVoteDate[],
  today?: string,
): string {
  return entries.some((entry) => isYearOnlyDue(entry, today))
    ? DUE_NO_RESULT_LABEL
    : DATE_PASSED_LABEL;
}

/** Disclosure summary under the calendar on /elections. */
export function passedVotesSummary(
  entries: readonly PassedVoteDate[],
  today?: string,
): string {
  return entries.some((entry) => isYearOnlyDue(entry, today))
    ? `${plural(entries.length, "election was", "elections were")} due, with no result in Civica’s data`
    : `${plural(entries.length, "date has passed", "dates have passed")} with no result in Civica’s data`;
}

export interface FutureElectionDate {
  electionDate: string | Date | null;
  temporalClass:
    "historical" | "source_dated_upcoming" | "projection_due" | "unknown";
}

/** Calendar date (UTC) in YYYY-MM-DD, the precision election dates carry. */
export function calendarDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * True once the date is behind `today` (YYYY-MM-DD). Election day itself is
 * not past. A term-length projection is only precise to the year, so it passes
 * when its year has ended.
 */
export function hasElectionDatePassed(
  { electionDate, temporalClass }: FutureElectionDate,
  today: string,
): boolean {
  if (!electionDate) return false;
  const date =
    typeof electionDate === "string"
      ? electionDate.slice(0, 10)
      : calendarDate(electionDate);
  return temporalClass === "projection_due"
    ? date.slice(0, 4) < today.slice(0, 4)
    : date < today;
}

export interface ElectionDateSplit<Row> {
  ahead: Row[];
  /** A source gave the date and it has gone by. */
  passed: Row[];
  /**
   * Term-length estimates whose year has ended. No date was ever recorded for
   * them, so they are never listed as an election that has taken place.
   */
  lapsedEstimates: Row[];
}

/** Sort rows dated after the audit by what is true of them on `today`. */
export function splitByElectionDate<Row>(
  rows: readonly Row[],
  dateOf: (row: Row) => FutureElectionDate,
  today: string,
): ElectionDateSplit<Row> {
  const split: ElectionDateSplit<Row> = {
    ahead: [],
    passed: [],
    lapsedEstimates: [],
  };
  for (const row of rows) {
    const date = dateOf(row);
    if (!hasElectionDatePassed(date, today)) split.ahead.push(row);
    else if (date.temporalClass === "projection_due") {
      split.lapsedEstimates.push(row);
    } else split.passed.push(row);
  }
  return split;
}
