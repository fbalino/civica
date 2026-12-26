/**
 * Calendar-validated YYYY-MM-DD parsing for legislative bill adapters and
 * pre-write validation. Rejects impossible calendar dates such as
 * `2026-02-30` or `2026-04-31` before they reach PostgreSQL's `date` column.
 */
export function parseIsoCalendarDate(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Parse a `DD/MM/YYYY` date string into a calendar-validated `YYYY-MM-DD` date.
 */
export function parseDmyCalendarDate(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  return parseIsoCalendarDate(`${match[3]}-${match[2]}-${match[1]}`);
}
