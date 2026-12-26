/**
 * ATL-013 — single source of truth for which jurisdictions the bills /
 * legislative-activity pipeline actually covers, and the display labels
 * for its source ids.
 *
 * Derived directly from the six deployed cron routes under
 * `src/app/api/cron/bills/{us,uk,ca,de,fr,br}/route.ts` (each calls
 * `runBillsSync` with a fixed `jurisdictionSlug`/`iso2`) — not a guess.
 * `src/lib/bills/__tests__/atl-013-bills-coverage.test.ts` reads those six
 * route files as text and asserts this list matches them, so drift between
 * "what the crons actually sync" and "what we tell readers is covered"
 * fails a test instead of silently rotting.
 *
 * Consumers:
 *  - `src/app/(reader)/country/[slug]/civica-data/page.tsx` — the line an
 *    unsupported country shows in place of its bills.
 *  - `src/components/factbook/FactbookBills.tsx` — the supported-zero-row
 *    coverage state, plus chamber/source details when
 *    tracked rows exist on the Among all states → Bills section.
 *  - `src/app/api/countries/[slug]/bills/route.ts` — the public bills API;
 *    returns an explicit `coverage` object (not a bare empty array) for
 *    jurisdictions outside this list.
 */

import { inSentence } from "@/lib/text/place-in-sentence";

export interface BillsSupportedJurisdiction {
  /** `jurisdictions.slug` — matches the cron's `jurisdictionSlug` option. */
  slug: string;
  /** `jurisdictions.iso2` — matches the cron's `iso2` option. */
  iso2: string;
  name: string;
  /** `bills.source_id` values this jurisdiction's cron(s) write. */
  sourceIds: string[];
}

export const BILLS_SUPPORTED_JURISDICTIONS: readonly BillsSupportedJurisdiction[] =
  [
    {
      slug: "united-states",
      iso2: "US",
      name: "United States",
      sourceIds: ["congress_gov"],
    },
    {
      slug: "united-kingdom",
      iso2: "GB",
      name: "United Kingdom",
      sourceIds: ["uk_parliament"],
    },
    {
      slug: "canada",
      iso2: "CA",
      name: "Canada",
      sourceIds: ["legisinfo_ca"],
    },
    {
      slug: "germany",
      iso2: "DE",
      name: "Germany",
      sourceIds: ["bundestag_dip"],
    },
    {
      slug: "france",
      iso2: "FR",
      name: "France",
      sourceIds: ["data_assemblee_fr", "senat_fr"],
    },
    {
      slug: "brazil",
      iso2: "BR",
      name: "Brazil",
      sourceIds: ["camara_br", "senado_br"],
    },
  ];

export const BILLS_SUPPORTED_JURISDICTION_NAMES: readonly string[] =
  BILLS_SUPPORTED_JURISDICTIONS.map((j) => j.name);

export function isBillsSupportedSlug(slug: string): boolean {
  return BILLS_SUPPORTED_JURISDICTIONS.some((j) => j.slug === slug);
}

/** Publisher-facing label for each `bills.source_id`. */
export const BILLS_SOURCE_LABELS: Record<string, string> = {
  congress_gov: "U.S. Congress",
  uk_parliament: "UK Parliament",
  legisinfo_ca: "Parliament of Canada",
  camara_br: "Câmara dos Deputados",
  senado_br: "Senado Federal",
  bundestag_dip: "Bundestag",
  data_assemblee_fr: "Assemblée Nationale",
  senat_fr: "Sénat",
};

/**
 * The 0–4 normalised stage scale every source adapter maps onto (see
 * `src/lib/bills/stage.ts`). Kept alongside the jurisdiction list because
 * both are "how to read a bill row" taxonomy published to readers.
 */
export const BILLS_STAGE_LABELS: readonly string[] = [
  "Draft",
  "Committee",
  "Lower Floor",
  "Upper House",
  "Enacted",
];

/**
 * For an UNSUPPORTED jurisdiction: explains the gap instead of leaving a
 * bare empty bills list. Used by both the public API route's
 * `coverage.message` and the Among all states Bills section.
 */
export function billsCoverageMessage(countryName?: string): string {
  const names = BILLS_SUPPORTED_JURISDICTION_NAMES.join(", ");
  const subject = countryName ? inSentence(countryName).replace(/^the /, "The ") : "This jurisdiction";
  return `Civica's bills and legislative-activity tracking currently covers six jurisdictions: ${names}. ${subject} is not yet in that set. That is a gap in coverage, and says nothing about what is being debated there.`;
}

/**
 * For a SUPPORTED jurisdiction: states the same six-jurisdiction scope
 * without implying the current country is missing from it. Used by
 * `FactbookBills.tsx` for both populated and valid zero-row states.
 */
export function billsSupportedCoverageNote(): string {
  const names = BILLS_SUPPORTED_JURISDICTION_NAMES.join(", ");
  return `Civica's bills and legislative-activity tracking currently covers six jurisdictions: ${names}.`;
}
