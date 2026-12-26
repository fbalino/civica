"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { Beeswarm } from "@/components/charts/distribution";
import { ChangeDumbbell } from "@/components/charts/time";
import { DataTable } from "@/components/editorial/DataTable";
import { Select, Filters } from "@/components/editorial/Field";
import { FigureSection } from "@/components/editorial/FigureSection";
import { Note, Notice } from "@/components/editorial/Notice";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { SourceDot } from "@/components/SourceDot";
import { InfoNote } from "@/components/sources/InfoNote";
import { formatChartValue } from "@/lib/charts/format";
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
  type GovernanceChangeView,
} from "@/lib/governance-change/explorer";
import {
  GOVERNANCE_CHANGE_SERIES,
  governanceChangePath,
  type GovernanceChangeSeries,
} from "@/lib/governance-change/series";
import { summarize } from "@/components/charts/distribution/summary";
import { changeStory, middleMove } from "@/lib/governance-change/story";
import { readThroughWords } from "@/lib/indicators/history-catalog";
import { RELEASE_NOT_RECORDED } from "@/lib/indicators/release-label";
import { seriesScale } from "@/lib/indicators/series-scale";
import { EndpointRange } from "./EndpointRange";
import "./governance-change.css";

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
        This measure does not have figures for two different years.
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

const VIEWS: readonly { value: GovernanceChangeView; label: string }[] = [
  { value: "all", label: "Both ways" },
  { value: "increases", label: "Rises" },
  { value: "decreases", label: "Falls" },
];

function WindowForm({
  series,
  years,
  selection,
}: {
  series: GovernanceChangeSeries;
  years: readonly number[];
  selection: GovernanceChangeSelection;
}) {
  const { startYear, endYear, view } = selection;

  /** The page already holds every year of its series, so a new window needs no request. */
  function open(next: Partial<GovernanceChangeSelection>) {
    window.history.replaceState(null, "", windowPath(series, { ...selection, ...next }));
  }

  return (
    <>
      <Filters label="What to compare">
      <SegmentedControl
        ariaLabel="Measure"
        labelShown
        value={series.slug}
        options={GOVERNANCE_CHANGE_SERIES.map((entry) => ({ value: entry.slug, label: entry.shortLabel }))}
        hrefFor={(slug) => windowPath({ slug }, selection)}
      />
        <div className="governance-change-years">
        <Select inline label="From" value={startYear} onChange={(event) => open({ startYear: Number(event.target.value) })}>
          {years
            .filter((year) => year < endYear)
            .map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
        </Select>
        <Select inline label="To" value={endYear} onChange={(event) => open({ endYear: Number(event.target.value) })}>
          {years
            .filter((year) => year > startYear)
            .map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
        </Select>
        </div>
        <SegmentedControl ariaLabel="Direction" labelShown value={view} options={VIEWS} onChange={(next) => open({ view: next })} />
      </Filters>
      <noscript>
        <p className="editorial-meta">
          You need JavaScript to choose other years or a direction. You can
          switch measures without it.
        </p>
      </noscript>
    </>
  );
}

function windowPath(series: { slug: string }, { startYear, endYear, view }: GovernanceChangeSelection): string {
  return `${governanceChangePath(series)}?${new URLSearchParams({ start: String(startYear), end: String(endYear), view })}`;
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
  const scale = seriesScale(series.sourceId, series.indicator);
  if (!scale) throw new Error(`No scale is registered for ${series.slug}`);
  const visibleRows = governanceChangeViewRows(result, view);
  const upstreamVintage = archive.upstreamReleases.join(", ") || null;
  const story = changeStory(result, view, archive.isInverted);
  const typical = middleMove(result.rows);
  // The same number the dot picture draws its line at.
  const middle = summarize(result.rows.map((row) => ({ key: row.jurisdictionSlug, name: row.jurisdictionName, value: row.rawDelta })))?.median ?? null;
  const format = { digits: scale.digits };
  const [low, high] = scale.range;
  const publisher = sourceLabel(series.sourceId);
  const source = (
    <>
      Source: {publisher}, {series.label.replace(`${publisher} `, "")}{readThroughWords(series.sourceId)}{" "}
      <SourceDot
        source={series.sourceId}
        retrievedAt={archive.sourceLastSyncAt}
        upstreamVintage={upstreamVintage}
      />
    </>
  );
  const coverage = (
    <span>
      {result.comparableJurisdictions} of {result.eligibleJurisdictions}{" "}
      sovereign countries have a figure for both years.
    </span>
  );

  return (
    <div className="governance-change-figures">
      {story ? (
        <ChangeDumbbell
          beside
          headingLevel={2}
          title={story.title}
          description={
            <p>
              {series.shortLabel}, {publisher}, {result.startYear} to{" "}
              {result.endYear}. A rise or a fall is a move on the
              publisher&rsquo;s scale.
            </p>
          }
          about={
            <p>
              The thin line shows the range of changes obtained by moving either year by one, which indicates how sensitive the
              result is to the choice of years. It is not a confidence interval.
            </p>
          }
          items={story.items}
          dates={[String(result.startYear), String(result.endYear)]}
          scale={{ range: scale.range, ticks: scale.ticks, title: `${formatChartValue(low)} to ${formatChartValue(high)}`, ends: scale.ends }}
          format={format}
          rangeName="Range with neighboring years"
          order="given"
          byDirection
          notes={story.left > 0 ? <p>{story.left} more are in the <a href="#every-change">table below</a>.</p> : undefined}
          source={source}
        />
      ) : null}

      {story && view === "all" && typical !== null && middle !== null ? (
        <Beeswarm
          beside
          headingLevel={2}
          title={`The median change is ${formatChartValue(middle, { ...format, signed: true })}`}
          description={
            <p>
              One dot for each country&rsquo;s change from {result.startYear} to{" "}
              {result.endYear}.
            </p>
          }
          measure={`Change in ${series.shortLabel.toLowerCase()}, points of the publisher’s scale`}
          band={{ from: -typical, to: typical, label: `Half of the changes are ${formatChartValue(typical, format)} or less, up or down` }}
          values={result.rows.map((row) => ({ key: row.jurisdictionSlug, name: row.jurisdictionName, value: row.rawDelta }))}
          format={{ ...format, signed: true }}
          table={{ href: "#every-change", label: "See every change in the table" }}
          population={{ count: result.eligibleJurisdictions, name: "states in the series" }}
          source={source}
        />
      ) : null}

      <FigureSection
        headingLevel={2}
        id="every-change"
        title={
          story
            ? view === "increases"
              ? "Every rise"
              : view === "decreases"
                ? "Every fall"
                : "Every country with both years"
            : "Countries with both years, in alphabetical order"
        }
        notes={<p>{coverage}</p>}
        source={
          <div className="source-line-bar">
            <span>{source}</span>
            <InfoNote label="About this measure">
              <p>{series.definition}</p>
              <p>{scale.note}</p>
              <p>
                A country without a figure for both years is left out, not
                counted as zero.{" "}
                {upstreamVintage && upstreamVintage !== RELEASE_NOT_RECORDED ? `Release: ${upstreamVintage}.` : "The release is not recorded."}
              </p>
            </InfoNote>
          </div>
        }
      >
        {result.status === "no_ranking" ? (
          <Notice tone="warning">
            Too few countries have both years to rank them:{" "}
            {result.comparableJurisdictions} of {result.eligibleJurisdictions}.
            Civica ranks them only when at least {GOVERNANCE_CHANGE_MIN_COMPARABLE}{" "}
            countries, and {Math.round(GOVERNANCE_CHANGE_MIN_COVERAGE * 100)}% of
            those with any figure, have both.
          </Notice>
        ) : null}
        <DataTable
          key={`${startYear} ${endYear} ${view}`}
          caption={`${series.label}, ${result.startYear} and ${result.endYear}`}
          rows={visibleRows}
          rowKey={(row) => row.jurisdictionSlug}
          limit={{ rows: 20, noun: "countries", keep: true }}
          columns={[
            {
              id: "country",
              label: "Country",
              sortValue: (row) => row.jurisdictionName,
              cell: (row) => <Link href={`/country/${row.jurisdictionSlug}#evidence`} prefetch={false}>{row.jurisdictionName}</Link>,
            },
            { id: "start", label: String(result.startYear), numeric: true, priority: 2, sortValue: (row) => row.startValue, cell: (row) => formatChartValue(row.startValue, format) },
            { id: "end", label: String(result.endYear), numeric: true, priority: 2, sortValue: (row) => row.endValue, cell: (row) => formatChartValue(row.endValue, format) },
            { id: "change", label: "Change", meta: "by Civica", numeric: true, sortValue: (row) => row.rawDelta, cell: (row) => formatChartValue(row.rawDelta, { ...format, signed: true }) },
            {
              id: "range",
              label: "With neighboring years",
              numeric: true,
              priority: 2,
              cell: (row) => (
                <>
                  <EndpointRange row={row} format={format} isInverted={archive.isInverted} />
                  {row.directionStable ? null : <span className="governance-change-unsettled">Rise or fall depends on the years</span>}
                </>
              ),
            },
          ]}
        />
      </FigureSection>
    </div>
  );
}
