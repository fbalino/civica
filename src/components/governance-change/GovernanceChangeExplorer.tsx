"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { Banner } from "@/components/editorial/Banner";
import { Button } from "@/components/editorial/Button";
import { DataTable } from "@/components/editorial/DataTable";
import { Chip } from "@/components/editorial/Pill";
import { SourceDot } from "@/components/SourceDot";
import { sourceLabel } from "@/lib/data/sources";
import {
  buildGovernanceChangeResult,
  GOVERNANCE_CHANGE_MIN_COMPARABLE,
  GOVERNANCE_CHANGE_MIN_COVERAGE,
  governanceChangeSelection,
  governanceChangeViewRows,
  governanceChangeYears,
  type GovernanceChangeArchive,
  type GovernanceChangeSelection,
} from "@/lib/governance-change/explorer";
import {
  GOVERNANCE_CHANGE_SERIES,
  governanceChangePath,
  type GovernanceChangeSeries,
} from "@/lib/governance-change/series";

function formatValue(value: number): string {
  return new Intl.NumberFormat("en", {
    maximumFractionDigits: 3,
  }).format(value);
}

function formatDelta(value: number): string {
  const rendered = formatValue(Math.abs(value));
  return value > 0 ? `+${rendered}` : value < 0 ? `−${rendered}` : "0";
}

const seriesKey = (series: GovernanceChangeSeries) =>
  `${series.sourceId}:${series.indicator}`;

interface ExplorerProps {
  series: GovernanceChangeSeries;
  archive: GovernanceChangeArchive;
}

const NO_QUERY = new URLSearchParams();

/** The default window: what the cached page holds and works without JS. */
export function GovernanceChangeDefaultWindow(props: ExplorerProps) {
  return <GovernanceChangeWindow {...props} query={NO_QUERY} />;
}

/** The window named by the address. Render it under `<Suspense>`. */
export function GovernanceChangeExplorer(props: ExplorerProps) {
  return <GovernanceChangeWindow {...props} query={useSearchParams()} />;
}

function GovernanceChangeWindow({
  series,
  archive,
  query,
}: ExplorerProps & { query: { get(name: string): string | null } }) {
  const years = useMemo(
    () => governanceChangeYears(archive.countries),
    [archive.countries],
  );
  const selection = governanceChangeSelection(years, query);
  if (!selection) {
    return (
      <Banner variant="info">
        This series has no valid two-endpoint window in the retained archive.
      </Banner>
    );
  }
  return (
    <>
      <WindowForm series={series} years={years} selection={selection} />
      <WindowResult series={series} archive={archive} selection={selection} />
    </>
  );
}

function WindowForm({
  series,
  years,
  selection: { startYear, endYear, view },
}: {
  series: GovernanceChangeSeries;
  years: readonly number[];
  selection: GovernanceChangeSelection;
}) {
  const router = useRouter();

  function openWindow(form: FormData) {
    const next =
      GOVERNANCE_CHANGE_SERIES.find(
        (entry) => seriesKey(entry) === form.get("series"),
      ) ?? series;
    const query = new URLSearchParams();
    for (const name of ["start", "end", "view"]) {
      query.set(name, String(form.get(name)));
    }
    const path = `${governanceChangePath(next)}?${query}`;
    // The page already holds every year of its own series.
    if (next.slug === series.slug) window.history.pushState(null, "", path);
    else router.push(path);
  }

  return (
    <form
      // A new address resets every control to the window it names.
      key={`${series.slug}|${startYear}|${endYear}|${view}`}
      className="editorial-filter-bar"
      method="get"
      action="/governance-change"
      onSubmit={(event) => {
        event.preventDefault();
        openWindow(new FormData(event.currentTarget));
      }}
    >
      <div className="editorial-filter-row">
        <label className="editorial-filter-form">
          <span className="editorial-filter-label">Series</span>
          <select name="series" defaultValue={seriesKey(series)}>
            {GOVERNANCE_CHANGE_SERIES.map((entry) => (
              <option key={entry.slug} value={seriesKey(entry)}>
                {entry.shortLabel} · {sourceLabel(entry.sourceId)}
              </option>
            ))}
          </select>
        </label>
        <label className="editorial-filter-form">
          <span className="editorial-filter-label">Start year</span>
          <select name="start" defaultValue={startYear}>
            {years
              .filter((year) => year < endYear)
              .map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
          </select>
        </label>
        <label className="editorial-filter-form">
          <span className="editorial-filter-label">End year</span>
          <select name="end" defaultValue={endYear}>
            {years
              .filter((year) => year > startYear)
              .map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
          </select>
        </label>
        <label className="editorial-filter-form">
          <span className="editorial-filter-label">View</span>
          <select name="view" defaultValue={view}>
            <option value="all">All comparable countries</option>
            <option value="increases">Largest increases</option>
            <option value="decreases">Largest decreases</option>
          </select>
        </label>
        <Button type="submit" variant="secondary" size="sm">
          Apply window
        </Button>
      </div>
      <noscript>
        <p className="editorial-meta">
          Choosing other years or a view needs JavaScript. This page shows the
          default window; choosing a series works without it.
        </p>
      </noscript>
    </form>
  );
}

function WindowResult({
  series,
  archive,
  selection: { startYear, endYear, view },
}: ExplorerProps & { selection: GovernanceChangeSelection }) {
  const result = useMemo(
    () =>
      buildGovernanceChangeResult({
        countries: archive.countries,
        startYear,
        endYear,
        isInverted: archive.isInverted,
      }),
    [archive, startYear, endYear],
  );
  const visibleRows = governanceChangeViewRows(result, view);
  const upstreamVintage = archive.upstreamReleases.join(", ") || null;

  return (
    <>
      <div className="editorial-card">
        <div className="editorial-card-head">
          <div className="editorial-card-head-left">
            <strong>{series.label}</strong>
            <Chip
              variant={
                result.status === "ranked" ? "sage" : "sand"
              }
            >
              {result.status === "ranked"
                ? "Comparable ranking available"
                : "No ranking"}
            </Chip>
          </div>
          <span>
            <SourceDot
              source={series.sourceId}
              retrievedAt={archive.sourceLastSyncAt}
              upstreamVintage={upstreamVintage}
            />{" "}
            {sourceLabel(series.sourceId)}
          </span>
        </div>
        <p className="editorial-card-desc">
          {series.definition} Window: {result.startYear}–
          {result.endYear}. Exact endpoints exist for{" "}
          {result.comparableJurisdictions} of{" "}
          {result.eligibleJurisdictions} sovereign-state records with
          any retained observation (
          {Math.round(result.coverageRatio * 100)}%).
        </p>
        <p className="editorial-card-desc">
          Native scale: {series.nativeScale}. Captured release
          {archive.upstreamReleases.length === 1 ? "" : "s"}:{" "}
          {upstreamVintage ?? "not recorded"}. Method:{" "}
          {archive.methodVersions.join(", ") || "not recorded"}.
        </p>
      </div>

      {result.status === "no_ranking" ? (
        <Banner variant="warn">
          Civica is withholding the movers ordering because{" "}
          {result.reason}. The table remains alphabetical and shows
          only countries with both exact endpoint observations. Ranking
          requires at least {GOVERNANCE_CHANGE_MIN_COMPARABLE} countries
          and{" "}
          {Math.round(GOVERNANCE_CHANGE_MIN_COVERAGE * 100)}% coverage
          of countries with any observation in this source series.
        </Banner>
      ) : null}

      <DataTable aria-label={`${series.label} source-native changes`}>
        <thead>
          <tr>
            <th scope="col">
              {result.status === "ranked" ? "Position" : "Order"}
            </th>
            <th scope="col">Country</th>
            <th scope="col">{result.startYear}</th>
            <th scope="col">{result.endYear}</th>
            <th scope="col">Native change</th>
            <th scope="col">Adjacent-endpoint range</th>
            <th scope="col">Direction sensitivity</th>
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row, index) => (
            <tr key={row.jurisdictionSlug}>
              <td>{result.status === "ranked" ? index + 1 : "—"}</td>
              <th scope="row">
                <Link href={`/country/${row.jurisdictionSlug}/civica-data#ci-long-run`}>
                  {row.jurisdictionName}
                </Link>
              </th>
              <td>{formatValue(row.startValue)}</td>
              <td>{formatValue(row.endValue)}</td>
              <td>{formatDelta(row.rawDelta)}</td>
              <td>
                {formatDelta(row.sensitivityMin)} to{" "}
                {formatDelta(row.sensitivityMax)}
                <small>
                  {row.sensitivityWindowCount} observed endpoint
                  combinations
                </small>
              </td>
              <td>
                {row.directionStable
                  ? "Same direction"
                  : "Direction changes"}
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>

      <Banner variant="info">
        Missing endpoint years exclude a country from this window; they
        never become zero or “no change.” The adjacent-endpoint range is
        a sensitivity check, not a statistical confidence interval.
        {" "}
        {series.comparabilityNote}
      </Banner>
    </>
  );
}
