import { comparePublicLabels } from "@/lib/i18n/presentation";

export const GOVERNANCE_CHANGE_CONTRACT =
  "source-native-governance-change/v1" as const;
export const GOVERNANCE_CHANGE_MIN_COMPARABLE = 30;
export const GOVERNANCE_CHANGE_MIN_COVERAGE = 0.5;

/**
 * One country's retained observations: `values[i]` belongs to the year
 * `firstYear + i`, and an unobserved year inside the run is null.
 */
export interface GovernanceChangeCountry {
  name: string;
  slug: string;
  firstYear: number;
  values: Array<number | null>;
}

/** Every retained observation of one publisher series, with its release. */
export interface GovernanceChangeArchive {
  countries: GovernanceChangeCountry[];
  isInverted: boolean;
  sourceLastSyncAt: string | null;
  upstreamReleases: string[];
  methodVersions: string[];
  artifactHashes: string[];
}

export type GovernanceChangeView = "all" | "increases" | "decreases";

export interface GovernanceChangeSelection {
  startYear: number;
  endYear: number;
  view: GovernanceChangeView;
}

export interface GovernanceChangeRow {
  jurisdictionName: string;
  jurisdictionSlug: string;
  startValue: number;
  endValue: number;
  rawDelta: number;
  publisherAlignedDelta: number;
  sensitivityMin: number;
  sensitivityMax: number;
  /** Start/end year pairs with both observations, including this one. */
  sensitivityWindowCount: number;
  directionStable: boolean;
}

export interface GovernanceChangeResult {
  schemaVersion: typeof GOVERNANCE_CHANGE_CONTRACT;
  status: "ranked" | "no_ranking";
  reason: string | null;
  startYear: number;
  endYear: number;
  eligibleJurisdictions: number;
  comparableJurisdictions: number;
  coverageRatio: number;
  rows: GovernanceChangeRow[];
}

function direction(value: number): -1 | 0 | 1 {
  if (Math.abs(value) < 1e-12) return 0;
  return value > 0 ? 1 : -1;
}

export function buildGovernanceChangeResult(input: {
  countries: readonly GovernanceChangeCountry[];
  startYear: number;
  endYear: number;
  isInverted: boolean;
  minComparable?: number;
  minCoverage?: number;
}): GovernanceChangeResult {
  if (input.startYear >= input.endYear) {
    throw new Error("The governance-change window must move forward in time.");
  }
  const orient = (delta: number) => (input.isInverted ? -delta : delta);
  const rows: GovernanceChangeRow[] = [];
  for (const country of input.countries) {
    const valueIn = (year: number) =>
      country.values[year - country.firstYear] ?? undefined;
    const startValue = valueIn(input.startYear);
    const endValue = valueIn(input.endYear);
    if (startValue === undefined || endValue === undefined) continue;
    const rawDelta = endValue - startValue;
    const publisherAlignedDelta = orient(rawDelta);
    const sensitivityValues: number[] = [];
    for (const startYear of [
      input.startYear - 1,
      input.startYear,
      input.startYear + 1,
    ]) {
      for (const endYear of [
        input.endYear - 1,
        input.endYear,
        input.endYear + 1,
      ]) {
        if (startYear >= endYear) continue;
        const alternativeStart = valueIn(startYear);
        const alternativeEnd = valueIn(endYear);
        if (
          alternativeStart === undefined ||
          alternativeEnd === undefined
        ) {
          continue;
        }
        sensitivityValues.push(orient(alternativeEnd - alternativeStart));
      }
    }
    const directions = sensitivityValues.map(direction);
    rows.push({
      jurisdictionName: country.name,
      jurisdictionSlug: country.slug,
      startValue,
      endValue,
      rawDelta,
      publisherAlignedDelta,
      sensitivityMin: Math.min(...sensitivityValues),
      sensitivityMax: Math.max(...sensitivityValues),
      sensitivityWindowCount: sensitivityValues.length,
      directionStable: directions.every(
        (value) => value === direction(publisherAlignedDelta),
      ),
    });
  }

  const eligibleJurisdictions = input.countries.length;
  const comparableJurisdictions = rows.length;
  const coverageRatio =
    eligibleJurisdictions === 0
      ? 0
      : comparableJurisdictions / eligibleJurisdictions;
  const minComparable =
    input.minComparable ?? GOVERNANCE_CHANGE_MIN_COMPARABLE;
  const minCoverage = input.minCoverage ?? GOVERNANCE_CHANGE_MIN_COVERAGE;
  const reasons: string[] = [];
  if (comparableJurisdictions < minComparable) {
    reasons.push(
      `${comparableJurisdictions} exact-window countries is below the ${minComparable}-country minimum`,
    );
  }
  if (coverageRatio < minCoverage) {
    reasons.push(
      `${Math.round(coverageRatio * 100)}% exact-window coverage is below the ${Math.round(minCoverage * 100)}% minimum`,
    );
  }
  const status = reasons.length ? "no_ranking" : "ranked";

  return {
    schemaVersion: GOVERNANCE_CHANGE_CONTRACT,
    status,
    reason: reasons.length ? reasons.join("; ") : null,
    startYear: input.startYear,
    endYear: input.endYear,
    eligibleJurisdictions,
    comparableJurisdictions,
    coverageRatio,
    rows:
      status === "ranked"
        ? rows.sort(
            (a, b) =>
              b.publisherAlignedDelta - a.publisherAlignedDelta ||
              comparePublicLabels(a.jurisdictionName, b.jurisdictionName),
          )
        : rows.sort((a, b) =>
            comparePublicLabels(a.jurisdictionName, b.jurisdictionName),
          ),
  };
}

/** Every year with at least one retained observation, ascending. */
export function governanceChangeYears(
  countries: readonly GovernanceChangeCountry[],
): number[] {
  const years = countries.flatMap(({ firstYear, values }) =>
    values.flatMap((value, index) =>
      value === null ? [] : [firstYear + index],
    ),
  );
  return [...new Set(years)].sort((a, b) => a - b);
}

/**
 * The window and view a query string asks for. An absent or invalid part
 * takes its default: the latest year, ten years before it, all countries.
 * Null when the archive has no two-year window.
 */
export function governanceChangeSelection(
  years: readonly number[],
  query: { get(name: string): string | null },
): GovernanceChangeSelection | null {
  const requested = (name: string) => {
    const year = Number(query.get(name) ?? Number.NaN);
    return years.includes(year) ? year : null;
  };
  const endYear = requested("end") ?? years.at(-1);
  if (endYear === undefined) return null;
  const requestedStart = requested("start");
  const startYear =
    requestedStart !== null && requestedStart < endYear
      ? requestedStart
      : (years.findLast((year) => year <= endYear - 10) ??
        years.find((year) => year < endYear));
  if (startYear === undefined) return null;
  const view = query.get("view");
  return {
    startYear,
    endYear,
    view: view === "increases" || view === "decreases" ? view : "all",
  };
}

/** The result rows a view shows, in its order. */
export function governanceChangeViewRows(
  result: GovernanceChangeResult,
  view: GovernanceChangeView,
): GovernanceChangeRow[] {
  if (result.status !== "ranked" || view === "all") return result.rows;
  return view === "increases"
    ? result.rows.filter((row) => row.publisherAlignedDelta > 0)
    : result.rows.filter((row) => row.publisherAlignedDelta < 0).reverse();
}
