export const PUBLIC_CONTENT_LANGUAGE = "en" as const;
export const PUBLIC_PRESENTATION_LOCALE = "en-US" as const;
export const PUBLIC_COLLATION_VERSION =
  "civica-public-english-collation/v1" as const;

const publicCollator = new Intl.Collator(PUBLIC_PRESENTATION_LOCALE, {
  usage: "sort",
  sensitivity: "base",
  numeric: true,
  ignorePunctuation: false,
});

export function comparePublicLabels(left: string, right: string): number {
  return publicCollator.compare(left.normalize("NFC"), right.normalize("NFC"));
}

const MAX_FORMATTER_CACHE = 64;

function formatterCacheKey(options: object): string {
  const entries = Object.entries(options)
    .filter(([, value]) => value !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return JSON.stringify(entries);
}

function getCachedFormatter<T>(
  cache: Map<string, T>,
  key: string,
  create: () => T,
): T {
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  if (cache.size >= MAX_FORMATTER_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const created = create();
  cache.set(key, created);
  return created;
}

const numberFormatters = new Map<string, Intl.NumberFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

export function formatPublicNumber(
  value: number,
  options: Intl.NumberFormatOptions = {},
): string {
  const key = formatterCacheKey(options);
  return getCachedFormatter(
    numberFormatters,
    key,
    () => new Intl.NumberFormat(PUBLIC_PRESENTATION_LOCALE, options),
  ).format(value);
}

/**
 * "176,215 km²". Sources round an area to whole square kilometers, so a stored
 * zero is a place smaller than one, never a place without land.
 */
export function formatArea(squareKilometers: number): string {
  return squareKilometers > 0 ? `${formatPublicNumber(squareKilometers)} km²` : "under 1 km²";
}

const COMPACT = [
  { from: 999_500_000, unit: 1e9, digits: 2, suffix: "B" },
  { from: 999_950, unit: 1e6, digits: 1, suffix: "M" },
  { from: 1e3, unit: 1e3, digits: 0, suffix: "K" },
] as const;

/** A count of people at a glance: "1.41B", "3.4M", "640K". The same place prints the same words on every page. */
export function formatPopulation(value: number): string {
  const size = COMPACT.find(({ from }) => value >= from);
  if (!size) return formatPublicNumber(Math.round(value));
  return `${(value / size.unit).toFixed(size.digits)}${size.suffix}`;
}

const DATE_WITHOUT_ZONE =
  /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?$/;

/**
 * The database returns `timestamp` columns as UTC text with no zone. JavaScript
 * would read that as the reader's local time, so a missing zone means UTC here.
 */
function publicDate(value: Date | string): Date {
  if (value instanceof Date) return value;
  const parts = DATE_WITHOUT_ZONE.exec(value);
  return new Date(parts ? `${parts[1]}T${parts[2] ?? "00:00"}Z` : value);
}

const DAY = { year: "numeric", month: "long", day: "numeric" } as const;

const PUBLIC_DATE_STYLES = {
  /** July 8, 2026 */
  long: DAY,
  /** July 2026 */
  month: { year: "numeric", month: "long" },
  /** July 8, 2026 at 02:05 PM UTC */
  dateTime: {
    ...DAY,
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * Every date the site prints. Dates are UTC: the server and every reader see
 * the same day, and a date-only value never slips to the day before for
 * readers west of Greenwich. A clock time carries its "UTC" label. The one
 * exception is the day a reader opened a citation, which is their own.
 */
export function formatPublicDate(
  value: Date | string,
  style: keyof typeof PUBLIC_DATE_STYLES | Intl.DateTimeFormatOptions,
): string {
  const date = publicDate(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    ...(typeof style === "string" ? PUBLIC_DATE_STYLES[style] : style),
  };
  const key = formatterCacheKey(options);
  return getCachedFormatter(
    dateFormatters,
    key,
    () => new Intl.DateTimeFormat(PUBLIC_PRESENTATION_LOCALE, options),
  ).format(date);
}

/** A stored sentence with its "2026-07-25" as the rest of the page writes it. The record keeps its own form, and a date inside an identifier stays. */
export const withWrittenDates = (text: string): string =>
  text.replace(/(?<![\w/=.-])20\d\d-\d\d-\d\d(?![\w/-])/g, (date) => formatPublicDate(date, "long"));

/**
 * English display name for a publisher-supplied BCP-47 language tag, for
 * visible source-language labels. Mechanical `Intl.DisplayNames` lookup in the
 * public presentation locale; an unrecognized tag is shown verbatim rather
 * than being guessed.
 */
export function publicLanguageName(languageTag: string): string {
  try {
    const display = new Intl.DisplayNames(PUBLIC_PRESENTATION_LOCALE, {
      type: "language",
    }).of(languageTag);
    return display && display !== languageTag.toLowerCase()
      ? display
      : languageTag;
  } catch {
    return languageTag;
  }
}
