"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { Button } from "@/components/editorial/Button";
import { DataTable } from "@/components/editorial/DataTable";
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
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import { Tag } from "@/components/editorial/Tag";
import { Note, Notice } from "@/components/editorial/Notice";
import { Select, Filters } from "@/components/editorial/Field";
import {
  EndpointRange,
  formatNativeDelta,
  formatNativeValue,
} from "./EndpointRange";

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
      <Note>
        This series has no valid two-endpoint window in the retained archive.
      </Note>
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
      method="get"
      action="/governance-change"
      onSubmit={(event) => {
        event.preventDefault();
        openWindow(new FormData(event.currentTarget));
      }}
    >
      <Filters label="Window">
        <Select label="Series" name="series" defaultValue={seriesKey(series)}>
            {GOVERNANCE_CHANGE_SERIES.map((entry) => (
              <option key={entry.slug} value={seriesKey(entry)}>
                {entry.shortLabel} · {sourceLabel(entry.sourceId)}
              </option>
            ))}
          </Select>
        <Select label="Start year" name="start" defaultValue={startYear}>
            {years
              .filter((year) => year < endYear)
              .map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
          </Select>
        <Select label="End year" name="end" defaultValue={endYear}>
            {years
              .filter((year) => year > startYear)
              .map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
          </Select>
        <Select label="View" name="view" defaultValue={view}>
            <option value="all">All comparable countries</option>
            <option value="increases">Largest increases</option>
            <option value="decreases">Largest decreases</option>
          </Select>
        <Button type="submit" variant="secondary">
          Apply window
        </Button>
      </Filters>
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
  const releases = [
    ...new Set(archive.upstreamReleases.map(readerReleaseLabel)),
  ];
  const upstreamVintage = releases.join(", ") || null;

  return (
    <>
      <div className="editorial-card">
        <div className="editorial-card-head">
          <div className="editorial-card-head-left">
            <strong>{series.label}</strong>
            <Tag
              tone={
                result.status === "ranked" ? "success" : "warning"
              }
            >
              {result.status === "ranked"
                ? "Comparable ranking available"
                : "No ranking"}
            </Tag>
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
          {releases.length === 1 ? "" : "s"}:{" "}
          {upstreamVintage ?? "not recorded"}. Method:{" "}
          {archive.methodVersions.join(", ") || "not recorded"}.
        </p>
      </div>

      {result.status === "no_ranking" ? (
        <Notice tone="warning">
          Civica is withholding the movers ordering because{" "}
          {result.reason}. The table remains alphabetical and shows
          only countries with both exact endpoint observations. Ranking
          requires at least {GOVERNANCE_CHANGE_MIN_COMPARABLE} countries
          and{" "}
          {Math.round(GOVERNANCE_CHANGE_MIN_COVERAGE * 100)}% coverage
          of countries with any observation in this source series.
        </Notice>
      ) : null}

      <DataTable
        caption={`${series.label} source-native changes`}
        captionHidden
        rows={visibleRows.map((row, index) => ({ row, position: index + 1 }))}
        rowKey={({ row }) => row.jurisdictionSlug}
        columns={[
          {
            id: "country",
            label: "Country",
            sortValue: ({ row }) => row.jurisdictionName,
            cell: ({ row }) => <Link href={`/country/${row.jurisdictionSlug}/civica-data#ci-long-run`}>{row.jurisdictionName}</Link>,
          },
          ...(result.status === "ranked"
            ? [{ id: "position", label: "Position", numeric: true, priority: 2, cell: ({ position }: { position: number }) => position } as const]
            : []),
          { id: "start", label: String(result.startYear), numeric: true, sortValue: ({ row }) => row.startValue, cell: ({ row }) => formatNativeValue(row.startValue) },
          { id: "end", label: String(result.endYear), numeric: true, sortValue: ({ row }) => row.endValue, cell: ({ row }) => formatNativeValue(row.endValue) },
          { id: "change", label: "Native change", numeric: true, sortValue: ({ row }) => row.rawDelta, cell: ({ row }) => formatNativeDelta(row.rawDelta) },
          { id: "range", label: "Adjacent-endpoint range", priority: 3, cell: ({ row }) => <EndpointRange row={row} /> },
          { id: "direction", label: "Direction sensitivity", priority: 2, cell: ({ row }) => (row.directionStable ? "Same direction" : "Direction changes") },
        ]}
      />

      <Note>
        Missing endpoint years exclude a country from this window; they
        never become zero or “no change.” The adjacent-endpoint range is
        a sensitivity check, not a statistical confidence interval.
        {" "}
        {series.comparabilityNote}
      </Note>
    </>
  );
}
