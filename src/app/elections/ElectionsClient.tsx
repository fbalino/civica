"use client";

import { useId, useMemo, useState } from "react";
import { CountryFlag } from "@/components/CountryFlag";
import { Reveal } from "@/components/motion/Reveal";
import { PageHero } from "@/components/PageHero";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { InfoTip } from "@/components/editorial/Tooltip";
import { Button } from "@/components/editorial/Button";
import {
  CountrySearchCombobox,
  type CountrySearchOption,
} from "@/components/CountrySearchCombobox";
import { pageHeroArt } from "@/lib/data/page-hero-art";
import { DATE_PASSED_LABEL } from "@/lib/elections/date-status";
import type {
  CountryElectionCoverage,
  ElectionCountry,
  ElectionCoverage,
  ElectionResult,
  ElectionSource,
  ElectionsPageModel,
  PastElection,
  UpcomingElection,
} from "@/lib/elections/page-model";
import { seatCountLabel } from "@/lib/legislatures/seat-attribution";

/** Every dot on the page references one shared provenance legend. */
const SOURCE_SCOPE = "elections";

const NO_COVERAGE: CountryElectionCoverage = {
  historicalRecords: 0,
  sourceDatedFuture: 0,
  datePassed: 0,
  hasProjection: false,
  compiledResults: 0,
};

const EMPTY_MODEL: ElectionsPageModel = {
  countries: [],
  sources: [],
  upcoming: [],
  datePassed: [],
  lapsedEstimates: 0,
  past: [],
};

const REGIONS = [
  "All Regions",
  "Africa",
  "Americas",
  "Asia",
  "Europe",
  "Oceania",
];
const TYPES = ["All Types", "Presidential", "Legislative"];
const REGION_CONTINENTS: Record<string, string[]> = {
  Americas: ["North America", "South America"],
};

const ESTIMATE_NOTE =
  "Civica-computed estimate from the chamber's term length — not a source-confirmed date.";

function matchesRegion(
  continent: string | null,
  regionFilter: string,
): boolean {
  if (regionFilter === "All Regions") return true;
  const acceptedContinents = REGION_CONTINENTS[regionFilter] ?? [regionFilter];
  return continent !== null && acceptedContinents.includes(continent);
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "TBD";
  const d = new Date(dateStr + "T00:00:00Z");
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Estimated dates are only meaningful to the year; show "Est. 2029". */
function formatEstimate(dateStr: string | null): string {
  if (!dateStr) return "Est. TBD";
  return `Est. ${dateStr.split("-")[0]}`;
}

function ElectionSourceDot({ source }: { source: ElectionSource | null }) {
  return source ? <SourceDot {...source} legendScope={SOURCE_SCOPE} /> : null;
}

export default function ElectionsClient({
  elections,
  coverage,
  countryCoverage,
}: {
  /** Null when the election records could not be read. */
  elections: ElectionsPageModel | null;
  coverage: ElectionCoverage;
  /** Audited coverage by country slug; a missing slug has no records. */
  countryCoverage: Record<string, CountryElectionCoverage>;
}) {
  const [regionFilter, setRegionFilter] = useState("All Regions");
  const [typeFilter, setTypeFilter] = useState("All Types");
  // Country narrowing via the hero typeahead (mirrors the /country landing tab).
  const [countryFilter, setCountryFilter] =
    useState<CountrySearchOption | null>(null);

  const available = elections !== null;
  const { countries, sources, upcoming, datePassed, lapsedEstimates, past } =
    elections ?? EMPTY_MODEL;
  const projectionCount = upcoming.filter((row) => row.projected).length;
  const sourceAt = (index: number | null) =>
    index === null ? null : sources[index];
  const selectedCoverage = countryFilter
    ? (countryCoverage[countryFilter.slug] ?? NO_COVERAGE)
    : null;

  const [filteredUpcoming, filteredDatePassed, filteredRecent] = useMemo(() => {
    const passesFilters = (row: { country: number; type: string | null }) => {
      const country = countries[row.country];
      if (countryFilter && country.slug !== countryFilter.slug) return false;
      if (!matchesRegion(country.continent, regionFilter)) return false;
      return (
        typeFilter === "All Types" ||
        row.type?.toLowerCase() === typeFilter.toLowerCase()
      );
    };
    return [
      upcoming.filter(passesFilters),
      datePassed.filter(passesFilters),
      past.filter(passesFilters),
    ];
  }, [
    countries,
    upcoming,
    datePassed,
    past,
    regionFilter,
    typeFilter,
    countryFilter,
  ]);

  const filteredProjectionCount = filteredUpcoming.filter(
    (row) => row.projected,
  ).length;
  const filteredSourceDatedCount =
    filteredUpcoming.length - filteredProjectionCount;

  // Past events arrive newest first, so each year is one run of rows.
  const recentByYear = useMemo(() => {
    const years: Array<{ year: string; items: PastElection[] }> = [];
    for (const row of filteredRecent) {
      const year = row.date?.slice(0, 4);
      if (!year) continue;
      const current = years.at(-1);
      if (current?.year === year) current.items.push(row);
      else years.push({ year, items: [row] });
    }
    return years;
  }, [filteredRecent]);

  const anyFilterActive =
    countryFilter !== null ||
    regionFilter !== "All Regions" ||
    typeFilter !== "All Types";

  return (
    <>
      {/* Canonical full-bleed page hero (shared PageHero shell) with a centered
          country typeahead — the same CountrySearchCombobox the /country landing
          tab uses. Selecting a country narrows every list below client-side. */}
      <PageHero
        /* PUBLIC_CLAIM: elections.qualified-corpus */
        eyebrow="Elections"
        titleId="elections-hero-title"
        title="National election records, audited row by row."
        description={
          <>
            Latest legislative contests, uneven presidential history, and
            separately labelled term-length projections. Coverage limitations
            and unresolved-row counts remain visible.
          </>
        }
        engraving={pageHeroArt("elections")}
        search={
          <CountrySearchCombobox
            placeholder="Filter by country&hellip;"
            ariaLabel="Filter elections by country"
            onSelect={(c) => setCountryFilter(c)}
          />
        }
      />

      <div className="cv-container elections-body">
        <SourceDotLegend scope={SOURCE_SCOPE} dots={sources} />
        {/* Stats — matching Index page pattern. */}
        <Reveal
          as="div"
          amount={0.4}
          className="index-stats-row elections-stats"
        >
          {[
            {
              value: coverage.qualifiedEvents,
              label: "Elections on record",
            },
            {
              value: coverage.sovereignJurisdictions,
              label: "Sovereign jurisdictions",
            },
            {
              value: available ? upcoming.length - projectionCount : "—",
              label: "Dates still ahead",
            },
            {
              value: available ? projectionCount : "—",
              label: "Due-date projections",
            },
          ].map((s, i, arr) => (
            <div key={s.label} style={{ display: "contents" }}>
              <div className="index-stat">
                <span className="index-stat__value">{s.value}</span>
                <span className="index-stat__label">{s.label}</span>
              </div>
              {i < arr.length - 1 && <div className="index-stat-divider" />}
            </div>
          ))}
        </Reveal>

        {/* Explainer link — how electoral systems turn votes into seats */}
        <Reveal
          as="a"
          amount={0.4}
          href="/elections/systems"
          className="elections-explainer-link"
        >
          <span className="elections-explainer-link__body">
            <span className="elections-explainer-link__eyebrow">Explainer</span>
            <span className="elections-explainer-link__title">
              How electoral systems work
            </span>
            <span className="elections-explainer-link__dek">
              First past the post, proportional, mixed-member, ranked choice,
              and two-round — illustrated with sourced country records.
            </span>
          </span>
          <span className="elections-explainer-link__arrow" aria-hidden="true">
            →
          </span>
        </Reveal>

        <Reveal as="aside" amount={0.3} className="editorial-banner editorial-banner--info">
          <strong>Date semantics:</strong> election dates are Gregorian calendar
          dates without a time of day or source time zone. UTC is used only to
          prevent browser date shifts; it does not mean the event occurs at
          midnight UTC. Projections are shown at year precision. Civica last
          audited these records on {formatDate(coverage.asOf)}; an election
          dated after that whose day has gone by is listed as &ldquo;
          {DATE_PASSED_LABEL}&rdquo;.
        </Reveal>

        <Reveal
          as="div"
          amount={0.3}
          className="elections-exports"
        >
          <Button
            href="/api/v1/elections?format=json"
            variant="secondary"
            size="sm"
          >
            Export qualified JSON
          </Button>
          <Button
            href="/api/v1/elections?format=csv"
            variant="secondary"
            size="sm"
          >
            Export qualified CSV
          </Button>
          <span className="editorial-empty">
            Rights-filtered: restricted IPU and IDEA rows and fields are named
            in the withheld manifest, not silently omitted.
          </span>
        </Reveal>

        {/* Filters */}
        <Reveal
          as="div"
          amount={0.4}
          role="group"
          aria-labelledby="election-filter-label"
          className="elections-filters"
        >
          <span id="election-filter-label" className="sr-only">
            Filter election records
          </span>
          <label className="sr-only" htmlFor="election-region-filter">
            Region
          </label>
          <select
            id="election-region-filter"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="cv-select elections-region-select"
          >
            {REGIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              aria-pressed={typeFilter === t}
              className="index-continent-chip elections-type-chip"
            >
              {t}
            </button>
          ))}
          {/* Active country filter shown as a removable chip (mirrors the
              countries page's removable-filter affordance). */}
          {countryFilter && (
            <button
              type="button"
              onClick={() => setCountryFilter(null)}
              className="editorial-chip editorial-chip--accent editorial-chip--active elections-country-chip"
              aria-label={`Clear country filter: ${countryFilter.name}`}
            >
              {countryFilter.name}
              <span aria-hidden="true" className="elections-country-chip__x">
                ×
              </span>
            </button>
          )}
        </Reveal>

        <p className="sr-only" aria-live="polite">
          {filteredUpcoming.length} future records,{" "}
          {filteredDatePassed.length} with a passed date, and{" "}
          {filteredRecent.length} historical records match the current filters.
        </p>

        {countryFilter && selectedCoverage && (
          <Reveal as="aside" amount={0.2} className="editorial-banner">
            <strong>{countryFilter.name} coverage:</strong>{" "}
            {selectedCoverage.historicalRecords > 0
              ? `${selectedCoverage.historicalRecords} past ${selectedCoverage.historicalRecords === 1 ? "election" : "elections"} on record`
              : "no past election on record"}
            ; {selectedCoverage.compiledResults > 0
              ? `${selectedCoverage.compiledResults} with compiled results`
              : "results not compiled"}
            ; {selectedCoverage.sourceDatedFuture > 0
              ? `${selectedCoverage.sourceDatedFuture} future ${selectedCoverage.sourceDatedFuture === 1 ? "date" : "dates"} from a source`
              : "no future date from a source"}
            {selectedCoverage.datePassed > 0
              ? `; ${selectedCoverage.datePassed} whose date has passed without a recorded result`
              : ""}
            ; {selectedCoverage.hasProjection
              ? "a term-length projection is available"
              : "no term-length projection is available"}.
            {selectedCoverage.historicalRecords === 0 &&
              selectedCoverage.sourceDatedFuture === 0 &&
              selectedCoverage.datePassed === 0 &&
              !selectedCoverage.hasProjection && (
                <> No election row in the audited release is qualified for public display.</>
              )}
          </Reveal>
        )}

        {filteredDatePassed.length > 0 && (
          <Reveal as="section" amount={0.15} className="elections-section">
            <div className="index-continent-header">
              <h2 className="index-continent-title">{DATE_PASSED_LABEL}</h2>
              <div className="index-continent-meta">
                <span>
                  {filteredDatePassed.length}{" "}
                  {filteredDatePassed.length === 1 ? "election" : "elections"}
                </span>
              </div>
            </div>
            <p className="editorial-empty">
              These recorded dates have gone by. Civica has not yet checked
              whether each vote took place or recorded its result.
            </p>
            <div className="index-card-grid">
              {filteredDatePassed.map((row) => (
                <DatedElectionCard
                  key={row.id}
                  election={row}
                  country={countries[row.country]}
                  source={sourceAt(row.source)}
                  hasPassed
                />
              ))}
            </div>
          </Reveal>
        )}

        {/* Upcoming Elections */}
        {filteredUpcoming.length > 0 && (
          <Reveal
            as="section"
            amount={0.15}
            className="elections-section"
          >
            <div className="index-continent-header">
              <h2 className="index-continent-title">
                Dates still ahead and due-date projections
              </h2>
              <div className="index-continent-meta">
                <span>
                  {filteredSourceDatedCount} events dated by a source ·{" "}
                  {filteredProjectionCount} projected from term length
                </span>
              </div>
            </div>
            <div className="index-card-grid">
              {filteredUpcoming.map((row) => (
                <DatedElectionCard
                  key={row.id}
                  election={row}
                  country={countries[row.country]}
                  source={sourceAt(row.source)}
                />
              ))}
            </div>
          </Reveal>
        )}
        {lapsedEstimates > 0 && !anyFilterActive && (
          <p className="editorial-empty">
            {lapsedEstimates}{" "}
            {lapsedEstimates === 1
              ? "term-length estimate is left out because its year has"
              : "term-length estimates are left out because their year has"}{" "}
            ended and Civica has no newer date.
          </p>
        )}
        {filteredUpcoming.length === 0 && (
          <Reveal
            as="section"
            amount={0.15}
            className="elections-section"
          >
            <div className="index-continent-header">
              <h2 className="index-continent-title">
                Dates still ahead and due-date projections
              </h2>
            </div>
            <p className="editorial-empty">
              {!available
                ? "Election records are temporarily unavailable."
                : anyFilterActive
                  ? "No future date or term-length projection matches these filters."
                  : "No future date or term-length projection is on record."}
            </p>
          </Reveal>
        )}

        {/* Audited historical timeline. Result rows are an optional enhancement;
            absence is rendered as a research-coverage state, not a blank card. */}
        <Reveal as="section" amount={0.1}>
          <div className="index-continent-header">
            <h2 className="index-continent-title">Historical Timeline</h2>
            <div className="index-continent-meta">
              {available ? (
                filteredRecent.length === 1 ? (
                  <span>1 past election</span>
                ) : (
                  <span>{filteredRecent.length} past elections</span>
                )
              ) : (
                <span>Data temporarily unavailable</span>
              )}
            </div>
          </div>

          <p className="editorial-empty">
            Where a card lists seats, the bars compare seats won, not votes.
          </p>

          <div className="elections-timeline">
            {recentByYear.map(({ year, items }) => (
              <div key={year}>
                <div className="elections-timeline__year">{year}</div>
                {items.map((election) => (
                  <TimelineCard
                    key={election.id}
                    election={election}
                    country={countries[election.country]}
                    source={sourceAt(election.source)}
                    turnoutSource={sourceAt(election.turnout?.source ?? null)}
                  />
                ))}
              </div>
            ))}

            {recentByYear.length === 0 && (
              <p className="elections-timeline__empty">
                {!available
                  ? "Election data is temporarily unavailable."
                  : anyFilterActive
                    ? "No past election matches the current filters."
                    : "No past election is on record."}
              </p>
            )}
          </div>
        </Reveal>

        {/* Audited corpus scope and source-rights posture. */}
        <Reveal as="section" amount={0.2} className="elsys-sources">
          <p>
            <strong>Qualification:</strong> the {coverage.baselineRows}-row
            baseline was audited as of {formatDate(coverage.asOf)}. It
            supports {coverage.qualifiedEvents} elections across{" "}
            {coverage.legislativeJurisdictions} jurisdictions with
            legislative records and {coverage.presidentialJurisdictions}{" "}
            with presidential records. {coverage.quarantinedRows} rows are
            withheld for provenance, identity, precision, status, or
            duplication problems. The {coverage.projectionGroups} public
            country/type projections show the earliest estimated due year,
            consolidate overlapping chamber-derived rows, and remain
            separate from source-dated future records.
          </p>
          <p>
            <strong>Sources and rights:</strong> legislative dates and
            qualified party-seat records use{" "}
            <a
              href="https://data.ipu.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              IPU Parline
            </a>{" "}
            (statement license CC BY-NC-SA 4.0); presidential dates use{" "}
            <a
              href="https://www.wikidata.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Wikidata
            </a>{" "}
            (CC0); {coverage.turnoutRows} turnout fields use{" "}
            <a
              href="https://www.idea.int/data-tools/data/voter-turnout-database"
              target="_blank"
              rel="noopener noreferrer"
            >
              International IDEA
            </a>{" "}
            (statement license CC BY-NC-SA 4.0). Civica&rsquo;s formal
            rights review is {coverage.ipuRightsReview} for IPU and{" "}
            {coverage.ideaRightsReview} for IDEA, so their data stays out of
            the public bulk export. Kosovo and Taiwan account for{" "}
            {coverage.limitedRecognitionJurisdictions} limited-recognition
            jurisdiction records and remain outside sovereign-state totals.
          </p>
        </Reveal>
      </div>
    </>
  );
}

function DatedElectionCard({
  election,
  country,
  source,
  hasPassed = false,
}: {
  election: UpcomingElection;
  country: ElectionCountry;
  source: ElectionSource | null;
  /** The recorded date is behind the render date and no outcome is recorded. */
  hasPassed?: boolean;
}) {
  return (
    <article className="index-country-card">
      <div className="index-card-top">
        <CountryFlag iso2={country.iso2} size={28} decorative />
        <div className="index-card-name-block">
          <a className="index-card-name" href={`/country/${country.slug}`}>
            {country.name}
          </a>
          <span className="index-card-capital elections-upcoming__type">
            {election.type} election
          </span>
        </div>
      </div>
      <div className="index-card-bottom">
        <div className="index-card-data elections-upcoming__date">
          {election.projected ? (
            // Civica-computed estimate: muted, distinct from a source date,
            // with the mandated InfoTip.
            <>
              <span className="index-card-datum elections-upcoming__estimate">
                {formatEstimate(election.date)}
              </span>
              <InfoTip content={ESTIMATE_NOTE} label="About this estimate" />
            </>
          ) : (
            <span className="index-card-datum elections-upcoming__source-date">
              {formatDate(election.date)}
            </span>
          )}
          <ElectionSourceDot source={source} />
        </div>
        {hasPassed ? (
          <span className="index-card-datum index-card-datum--dim">
            {DATE_PASSED_LABEL}
          </span>
        ) : (
          !election.projected &&
          election.status && (
            <span className="index-card-datum index-card-datum--dim">
              {election.status === "tentative"
                ? "Tentative source date"
                : election.status === "source_dated"
                  ? "Source-dated; schedule not independently verified"
                  : election.status.replaceAll("_", " ")}
            </span>
          )
        )}
      </div>
    </article>
  );
}

function TimelineCard({
  election,
  country,
  source,
  turnoutSource,
}: {
  election: PastElection;
  country: ElectionCountry;
  source: ElectionSource | null;
  turnoutSource: ElectionSource | null;
}) {
  const [expanded, setExpanded] = useState(true);
  const contentId = useId();
  const { turnout, results, related, system } = election;
  const branch =
    election.type?.toLowerCase() === "legislative" ? "legislative" : "executive";
  const hasCompiledResults =
    results.length > 0 || related.some((contest) => contest.results.length > 0);

  return (
    <div className={`elections-event elections-event--${branch}`}>
      <div className="cv-card">
        <div className="elections-event__header">
          <div className="elections-event__country">
            <CountryFlag iso2={country.iso2} size={24} decorative />
            <span className="elections-event__name">{country.name}</span>
          </div>
          <span className="gov-badge elections-event__type">
            {election.type}
          </span>
        </div>

        <button
          type="button"
          className="btn btn--text btn--sm"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? "Hide details" : "Show details"}
          <span aria-hidden="true">{expanded ? "↑" : "↓"}</span>
        </button>

        <div className="elections-event__meta">
          <span className="elections-event__sourced">
            {formatDate(election.date)}
            <ElectionSourceDot source={source} />
          </span>
          {system && (
            <a
              href={system.url}
              target="_blank"
              rel="noopener noreferrer"
              className="elections-event__system"
            >
              {system.label}
              <ElectionSourceDot source={source} />
            </a>
          )}
        </div>

        <div id={contentId} hidden={!expanded}>
          {/* Turnout — quiet stat, tabular numerals, sourced to IDEA. */}
          {turnout && (
            <div className="elections-turnout">
              <div className="elections-turnout__label">
                <span className="elections-event__sourced">
                  Voter Turnout
                  <ElectionSourceDot source={turnoutSource} />
                </span>
                <span className="elections-turnout__value">
                  {turnout.percent}%
                </span>
              </div>
              <div className="elections-turnout__track">
                <div
                  className="elections-turnout__fill"
                  style={{ width: `${turnout.percent}%` }}
                />
              </div>
            </div>
          )}

          {results.length > 0 && <ResultsBar results={results} />}

          {!hasCompiledResults && (
            <p className="editorial-empty">
              Results have not been compiled for this election.
            </p>
          )}

          {related.map((contest) => (
            <div key={contest.id} className="cv-card">
              <p>
                <strong>{contest.name ?? "Related chamber contest"}</strong>
                {" · "}
                {formatDate(contest.date)}
              </p>
              {contest.results.length > 0 ? (
                <ResultsBar results={contest.results} />
              ) : (
                <p className="editorial-empty">
                  Results have not been compiled for this chamber contest.
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ResultsBar({ results }: { results: ElectionResult[] }) {
  const usesSeats = results.some((result) => result.seats != null);
  const valueOf = (result: ElectionResult) =>
    (usesSeats ? result.seats : result.votesPercent) ?? 0;
  const maxValue = Math.max(...results.map(valueOf), 1);

  return (
    <div className="elections-results">
      {results.map((result, index) => (
        <div key={index} className="elections-result">
          <span className="elections-result__name">{result.label}</span>
          <div className="elections-result__track">
            <div
              className="elections-result__fill"
              style={{
                width: `${Math.round((valueOf(result) / maxValue) * 10000) / 100}%`,
                background: result.color,
              }}
            />
          </div>
          <span className="elections-result__value">
            {result.seats != null
              ? seatCountLabel(result.seats)
              : !usesSeats && result.votesPercent != null
                ? `${result.votesPercent}%`
                : ""}
          </span>
        </div>
      ))}
    </div>
  );
}
