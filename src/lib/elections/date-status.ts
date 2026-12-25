/**
 * Whether a recorded future election date is still ahead, judged against the
 * day the page is rendered. The audited release labels every row relative to
 * its own audit date, so a "future" row becomes a past date as time moves on;
 * that label alone must never decide what a reader is told.
 */

export const DATE_PASSED_LABEL = "Date passed, result not yet recorded";

/** Note under a passed election date; warns about seats only if some are shown. */
export function passedElectionNote(showsPartySeats: boolean): string {
  return showsPartySeats
    ? `${DATE_PASSED_LABEL}; seats shown may predate it`
    : DATE_PASSED_LABEL;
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
