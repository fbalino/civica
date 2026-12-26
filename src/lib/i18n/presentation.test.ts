import assert from "node:assert/strict";
import test from "node:test";

import {
  comparePublicLabels,
  formatPopulation,
  formatPublicDate,
  formatPublicNumber,
  PUBLIC_COLLATION_VERSION,
  PUBLIC_CONTENT_LANGUAGE,
  PUBLIC_PRESENTATION_LOCALE,
} from "./presentation";
import {
  ENTITY_NAME_FORM_CONTRACT,
  entityNameFormLabel,
  entityNameFormSchema,
} from "./name-forms";

test("the public presentation contract is explicit English, not browser-default locale", () => {
  assert.equal(PUBLIC_CONTENT_LANGUAGE, "en");
  assert.equal(PUBLIC_PRESENTATION_LOCALE, "en-US");
  assert.equal(PUBLIC_COLLATION_VERSION, "civica-public-english-collation/v1");
  assert.equal(formatPublicNumber(1234567.5), "1,234,567.5");
  assert.equal(
    formatPublicDate("2026-07-23", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    "July 23, 2026",
  );
});

test("dates read the same in every timezone", () => {
  const originalZone = process.env.TZ;
  try {
    for (const zone of ["America/Los_Angeles", "UTC", "Pacific/Kiritimati"]) {
      process.env.TZ = zone;
      assert.equal(formatPublicDate("2026-07-08", "long"), "July 8, 2026", zone);
      assert.equal(formatPublicDate("2026-01-01T00:30:00Z", "long"), "January 1, 2026", zone);
      assert.equal(formatPublicDate(new Date("2026-01-01T00:00:00Z"), "month"), "January 2026", zone);
      assert.equal(
        formatPublicDate("2026-07-08T23:05:00Z", "dateTime"),
        "July 8, 2026 at 11:05 PM UTC",
        zone,
      );
    }
  } finally {
    if (originalZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalZone;
  }
  assert.equal(formatPublicDate("not a date", "long"), "Date unavailable");
});

test("a database timestamp without a zone is UTC in every reader's time zone", () => {
  const readerZone = process.env.TZ;
  const options = {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZoneName: "short",
  } as const;
  try {
    for (const zone of ["UTC", "America/Montevideo", "Asia/Tokyo"]) {
      process.env.TZ = zone;
      for (const value of [
        "2026-05-03 23:44:47.173706",
        "2026-05-03T23:44:47",
        "2026-05-03T23:44:47.173Z",
        "2026-05-03T20:44:47-03:00",
      ]) {
        assert.equal(
          formatPublicDate(value, options),
          "May 3, 23:44 UTC",
          `${value} read in ${zone}`,
        );
      }
    }
  } finally {
    if (readerZone === undefined) delete process.env.TZ;
    else process.env.TZ = readerZone;
  }
  assert.equal(formatPublicDate("not a date", options), "Date unavailable");
});

test("English collation is deterministic across accents, punctuation, and numbers", () => {
  const values = ["Åland", "Albania", "Country 10", "Country 2", "Écuador"];
  assert.deepEqual(values.toSorted(comparePublicLabels), [
    "Åland",
    "Albania",
    "Country 2",
    "Country 10",
    "Écuador",
  ]);
});

test("name-form records retain multilingual source text without inference", () => {
  for (const [value, languageTag, scriptCode] of [
    ["الجمهورية التونسية", "ar", "Arab"],
    ["מדינת ישראל", "he", "Hebr"],
    ["日本国", "ja", "Jpan"],
    ["República Oriental del Uruguay", "es-UY", "Latn"],
  ] as const) {
    const parsed = entityNameFormSchema.parse({
      contractVersion: ENTITY_NAME_FORM_CONTRACT,
      entityType: "jurisdiction",
      entityId: "00000000-0000-4000-8000-000000000001",
      value,
      languageTag,
      scriptCode,
      nameRole: "official",
      sourceId: "fixture",
      sourceUrl: "https://example.org/entity",
      retrievedAt: "2026-07-23T00:00:00.000Z",
      upstreamVintage: "fixture-2026-07-23",
      translationStatus: "not_translated",
      transliterationStatus: "not_transliterated",
    });
    assert.match(entityNameFormLabel(parsed), new RegExp(languageTag));
    assert.equal(parsed.value, value);
  }
});

test("name-form records reject unknown fields and unsupported translation claims", () => {
  const base = {
    contractVersion: ENTITY_NAME_FORM_CONTRACT,
    entityType: "person",
    entityId: "00000000-0000-4000-8000-000000000001",
    value: "Fixture",
    languageTag: "fr",
    scriptCode: "Latn",
    nameRole: "source",
    sourceId: "fixture",
    sourceUrl: "https://example.org/entity",
    retrievedAt: "2026-07-23T00:00:00.000Z",
    upstreamVintage: "fixture-2026-07-23",
    translationStatus: "civica_translation",
    transliterationStatus: "not_transliterated",
  };
  assert.equal(entityNameFormSchema.safeParse(base).success, false);
  assert.equal(
    entityNameFormSchema.safeParse({ ...base, languageTag: "en", extra: true })
      .success,
    false,
  );
});

test("a population is rounded the same way everywhere, and never into the wrong unit", () => {
  for (const [value, words] of [
    [1_409_128_296, "1.41B"],
    [999_999_999, "1.00B"],
    [123_294_513, "123.3M"],
    [3_384_688, "3.4M"],
    [999_970, "1.0M"],
    [640_064, "640K"],
    [812, "812"],
  ] as const) {
    assert.equal(formatPopulation(value), words);
  }
});

test("number and date formatters are cached per style and bounded in size", () => {
  const RealNumberFormat = Intl.NumberFormat;
  const RealDateTimeFormat = Intl.DateTimeFormat;
  let numberConstructs = 0;
  let dateConstructs = 0;
  const WrappedNumberFormat = function (this: unknown, ...args: ConstructorParameters<typeof Intl.NumberFormat>) {
    numberConstructs += 1;
    return new RealNumberFormat(...args);
  } as unknown as typeof Intl.NumberFormat;
  const WrappedDateTimeFormat = function (this: unknown, ...args: ConstructorParameters<typeof Intl.DateTimeFormat>) {
    dateConstructs += 1;
    return new RealDateTimeFormat(...args);
  } as unknown as typeof Intl.DateTimeFormat;

  Intl.NumberFormat = WrappedNumberFormat;
  Intl.DateTimeFormat = WrappedDateTimeFormat;
  try {
    const freshDateOpts = { year: "2-digit", month: "short", day: "numeric" } as const;
    const reversedDateOpts = { day: "numeric", month: "short", year: "2-digit" } as const;
    for (let i = 0; i < 20; i += 1) {
      assert.equal(formatPublicNumber(1234.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "1,234.50");
      assert.equal(formatPublicDate("2026-07-08", freshDateOpts), "Jul 8, 26");
      assert.equal(formatPublicDate("2026-07-08", reversedDateOpts), "Jul 8, 26");
    }
    assert.equal(numberConstructs, 1, "formatPublicNumber should reuse one formatter per option shape");
    assert.equal(dateConstructs, 1, "formatPublicDate should reuse one formatter regardless of option key order");

    // Distinct option shapes should remain bounded (a full store keeps the styles it has).
    const signs = ["auto", "always", "exceptZero", "never"] as const;
    for (let i = 0; i < 80; i += 1) {
      formatPublicNumber(1234.5, {
        minimumFractionDigits: i % 20,
        maximumFractionDigits: 20,
        signDisplay: signs[Math.floor(i / 20)],
      });
    }
    const full = numberConstructs;
    formatPublicNumber(1234.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    assert.equal(numberConstructs, full, "a style stored early is still reused when the store is full");
    formatPublicNumber(1234.5, { minimumFractionDigits: 19, maximumFractionDigits: 20, signDisplay: "never" });
    assert.equal(numberConstructs, full + 1, "a style past the limit is made again rather than stored");
  } finally {
    Intl.NumberFormat = RealNumberFormat;
    Intl.DateTimeFormat = RealDateTimeFormat;
  }
});
