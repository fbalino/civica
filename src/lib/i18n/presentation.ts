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

export function formatPublicNumber(
  value: number,
  options: Intl.NumberFormatOptions = {},
): string {
  return new Intl.NumberFormat(PUBLIC_PRESENTATION_LOCALE, options).format(
    value,
  );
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

export function formatPublicDate(
  value: Date | string,
  options: Intl.DateTimeFormatOptions,
): string {
  const date = publicDate(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(PUBLIC_PRESENTATION_LOCALE, {
    timeZone: "UTC",
    ...options,
  }).format(date);
}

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
