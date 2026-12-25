"use client";

import { useId, useMemo, useState } from "react";
import { CountryFlag } from "@/components/CountryFlag";
import { Reveal } from "@/components/motion/Reveal";
import { PageHero } from "@/components/PageHero";
import { SourceDot } from "@/components/SourceDot";
import { InfoTip } from "@/components/editorial/Tooltip";
import { Button } from "@/components/editorial/Button";
import {
  CountrySearchCombobox,
  type CountrySearchOption,
} from "@/components/CountrySearchCombobox";
import { resolvePartyColor } from "@/lib/data/party-colors";
import { DATE_PASSED_LABEL } from "@/lib/elections/date-status";
import { seatCountLabel } from "@/lib/legislatures/seat-attribution";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import { pageHeroArt } from "@/lib/data/page-hero-art";

interface ElectionRow {
  eventSourceUrl?: string | null;
  election: {
    id: string;
    electionDate: string | null;
    electionType: string | null;
    electionName: string | null;
    electoralSystem: string | null;
    turnoutPercent: number | null;
    dateConfidence: string | null;
  };
  jurisdiction: {
    slug: string;
    name: string;
    iso2: string | null;
    continent: string | null;
    status: JurisdictionStatusPresentation;
  };
  audit: {
    dateBasis: "source_confirmed" | "derived_term_projection" | "unknown";
    temporalClass:
      "historical" | "source_dated_upcoming" | "projection_due" | "unknown";
    sourceEventStatus: string;
    evidence: {
      sourceId: string | null;
      retrievedAt: string | null;
      rightsReview: "verified" | "pending" | "unknown";
    };
    fieldEvidence: {
      turnout: {
        sourceId: string;
        retrievedAt: string | null;
      } | null;
      results: {
        sourceId: string;
        retrievedAt: string | null;
      } | null;
    };
  } | null;
  relatedContests?: RecentElectionRow[];
}

interface Coverage {
  asOf: string;
  baselineRows: number;
  qualifiedEvents: number;
  quarantinedRows: number;
  legislativeJurisdictions: number;
  presidentialJurisdictions: number;
  turnoutRows: number;
  projectionGroups: number;
  limitedRecognitionJurisdictions: number;
  ipuRightsReview: "verified" | "pending";
  ideaRightsReview: "verified" | "pending";
}

interface RecentElectionRow extends ElectionRow {
  results?: Array<{
    partyName: string | null;
    partyColor: string | null;
    candidateName: string | null;
    votesPercent: number | null;
    seatsWon: number | null;
    isWinner: boolean | null;
  }>;
}

interface Stats {
  qualifiedEvents: number;
  sovereignJurisdictions: number;
  /** Null while the dated records are unavailable. */
  sourceDatedUpcoming: number | null;
  projectionGroups: number | null;
}

interface CountryCoverageState {
  historicalRecords: number;
  sourceDatedFuture: number;
  datePassed: number;
  hasProjection: boolean;
  compiledResults: number;
  quarantinedRecords: number;
}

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

function electionYear(dateStr: string | null): number | null {
  if (!dateStr) return null;
  return parseInt(dateStr.split("-")[0], 10);
}

export default function ElectionsClient({
  upcoming,
  datePassed,
  lapsedEstimates,
  recent,
  stats,
  coverage,
  countryOptions,
  countryCoverage,
  upcomingDataAvailable,
  historicalDataAvailable,
}: {
  /** Rows whose date is still ahead of the day this page was rendered. */
  upcoming: ElectionRow[];
  /** Rows dated after the audit whose date is now behind the render date. */
  datePassed: ElectionRow[];
  /** Term-length estimates left out because their year has ended. */
  lapsedEstimates: number;
  recent: ElectionRow[];
  stats: Stats | null;
  coverage: Coverage | null;
  countryOptions: CountrySearchOption[];
  countryCoverage: Record<string, CountryCoverageState>;
  upcomingDataAvailable: boolean;
  historicalDataAvailable: boolean;
}) {
  const [regionFilter, setRegionFilter] = useState("All Regions");
  const [typeFilter, setTypeFilter] = useState("All Types");
  // Country narrowing via the hero typeahead (mirrors the /country landing tab).
  const [countryFilter, setCountryFilter] =
    useState<CountrySearchOption | null>(null);

  const selectedCoverage = countryFilter
    ? countryCoverage[countryFilter.slug]
    : null;

  function passesFilters(e: ElectionRow): boolean {
    if (countryFilter && e.jurisdiction.slug !== countryFilter.slug)
      return false;
    if (!matchesRegion(e.jurisdiction.continent, regionFilter)) return false;
    if (
      typeFilter !== "All Types" &&
      e.election.electionType?.toLowerCase() !== typeFilter.toLowerCase()
    )
      return false;
    return true;
  }

  const filteredUpcoming = useMemo(
    () => upcoming.filter(passesFilters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upcoming, regionFilter, typeFilter, countryFilter],
  );

  const filteredDatePassed = useMemo(
    () => datePassed.filter(passesFilters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datePassed, regionFilter, typeFilter, countryFilter],
  );

  const filteredRecent = useMemo(
    () => recent.filter(passesFilters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recent, regionFilter, typeFilter, countryFilter],
  );

  const filteredSourceDatedCount = filteredUpcoming.filter(
    (row) => row.audit?.temporalClass === "source_dated_upcoming",
  ).length;
  const filteredProjectionCount = filteredUpcoming.filter(
    (row) => row.audit?.temporalClass === "projection_due",
  ).length;

  const recentByYear = useMemo(() => {
    const groups: Record<number, ElectionRow[]> = {};
    for (const e of filteredRecent) {
      const yr = electionYear(e.election.electionDate);
      if (yr) {
        (groups[yr] ??= []).push(e);
      }
    }
    return Object.entries(groups)
      .map(([y, items]) => ({ year: Number(y), items }))
      .sort((a, b) => b.year - a.year);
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
            countries={countryOptions}
            placeholder="Filter by country&hellip;"
            ariaLabel="Filter elections by country"
            onSelect={(c) => setCountryFilter(c)}
          />
        }
      />

      <div
        className="cv-container"
        style={{
          paddingTop: "var(--space-8)",
          paddingBottom: "var(--spacing-section-y)",
        }}
      >
        {/* Stats — matching Index page pattern. */}
        <Reveal
          as="div"
          amount={0.4}
          className="index-stats-row"
          style={{ marginBottom: "var(--space-7)" }}
        >
          {[
            {
              value: stats?.qualifiedEvents ?? "—",
              label: "Elections on record",
            },
            {
              value: stats?.sovereignJurisdictions ?? "—",
              label: "Sovereign jurisdictions",
            },
            {
              value: stats?.sourceDatedUpcoming ?? "—",
              label: "Dates still ahead",
            },
            {
              value: stats?.projectionGroups ?? "—",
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
          audited these records on {formatDate(coverage?.asOf ?? null)}; an
          election dated after that whose day has gone by is listed as
          &ldquo;{DATE_PASSED_LABEL}&rdquo;.
        </Reveal>

        <Reveal
          as="div"
          amount={0.3}
          style={{
            display: "flex",
            gap: "var(--space-3)",
            flexWrap: "wrap",
            marginBottom: "var(--space-6)",
          }}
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
          style={{
            display: "flex",
            gap: "var(--space-3)",
            marginBottom: "var(--space-7)",
            flexWrap: "wrap",
            alignItems: "center",
            paddingTop: "var(--space-6)",
            borderTop: "1px solid var(--color-divider)",
          }}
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
            className="cv-select"
            style={{
              minWidth: 140,
              padding: "8px 32px 8px 14px",
              fontSize: "var(--text-12)",
            }}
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
              className="index-continent-chip"
              style={{
                ...(typeFilter === t
                  ? {
                      background: "var(--color-accent)",
                      color: "var(--color-bg)",
                      borderColor: "var(--color-accent)",
                    }
                  : {}),
              }}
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
              className="editorial-chip editorial-chip--accent editorial-chip--active"
              aria-label={`Clear country filter: ${countryFilter.name}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "var(--space-1)",
              }}
            >
              {countryFilter.name}
              <span
                aria-hidden="true"
                style={{ fontSize: "var(--text-15)", lineHeight: 1 }}
              >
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
          <Reveal
            as="section"
            amount={0.15}
            style={{ marginBottom: "var(--space-8)" }}
          >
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
              {filteredDatePassed.map((e) => (
                <DatedElectionCard key={e.election.id} election={e} hasPassed />
              ))}
            </div>
          </Reveal>
        )}

        {/* Upcoming Elections */}
        {filteredUpcoming.length > 0 && (
          <Reveal
            as="section"
            amount={0.15}
            style={{ marginBottom: "var(--space-8)" }}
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
              {filteredUpcoming.map((e) => (
                <DatedElectionCard key={e.election.id} election={e} />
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
            style={{ marginBottom: "var(--space-8)" }}
          >
            <div className="index-continent-header">
              <h2 className="index-continent-title">
                Dates still ahead and due-date projections
              </h2>
            </div>
            <p className="editorial-empty">
              {!upcomingDataAvailable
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
              {historicalDataAvailable ? (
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

          <div style={{ position: "relative", marginTop: "var(--space-3)" }}>
            <div
              style={{
                position: "absolute",
                left: 20,
                top: 0,
                bottom: 0,
                width: 2,
                background: "var(--color-divider)",
              }}
            />

            {recentByYear.map(({ year, items }) => (
              <div key={year}>
                <div
                  style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: "var(--text-28)",
                    fontWeight: 400,
                    color: "var(--color-text-20)",
                    paddingLeft: 52,
                    marginBottom: "var(--space-5)",
                    marginTop: "var(--space-3)",
                  }}
                >
                  {year}
                </div>
                {items.map((e) => (
                  <TimelineCard key={e.election.id} election={e} />
                ))}
              </div>
            ))}

            {recentByYear.length === 0 && (
              <p
                style={{
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--text-15)",
                  color: "var(--color-text-25)",
                  padding: "40px 0",
                  textAlign: "center",
                }}
              >
                {!historicalDataAvailable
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
          {coverage ? (
            <>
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
            </>
          ) : (
            <p>Election qualification metadata is temporarily unavailable.</p>
          )}
        </Reveal>
      </div>
    </>
  );
}

function DatedElectionCard({
  election: e,
  hasPassed = false,
}: {
  election: ElectionRow;
  /** The recorded date is behind the render date and no outcome is recorded. */
  hasPassed?: boolean;
}) {
  const isEstimated = e.audit?.temporalClass === "projection_due";
  return (
    <article className="index-country-card">
      <div className="index-card-top">
        <CountryFlag iso2={e.jurisdiction.iso2} size={28} decorative />
        <div className="index-card-name-block">
          <a
            className="index-card-name"
            href={`/country/${e.jurisdiction.slug}`}
          >
            {e.jurisdiction.name}
          </a>
          <span
            className="index-card-capital"
            style={{ textTransform: "capitalize" }}
          >
            {e.election.electionType} election
          </span>
        </div>
      </div>
      <div className="index-card-bottom">
        <div
          className="index-card-data"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2)",
          }}
        >
          {isEstimated ? (
            // Civica-computed estimate — muted, distinct from a
            // source-confirmed date, with the mandated InfoTip.
            <>
              <span
                className="index-card-datum"
                style={{
                  color: "var(--color-text-40)",
                  fontStyle: "italic",
                }}
              >
                {formatEstimate(e.election.electionDate)}
              </span>
              <span style={{ display: "inline-flex" }}>
                <InfoTip
                  content={ESTIMATE_NOTE}
                  label="About this estimate"
                />
              </span>
              {e.audit?.evidence.sourceId && (
                <SourceDot
                  source={e.audit.evidence.sourceId}
                  retrievedAt={e.audit.evidence.retrievedAt}
                />
              )}
            </>
          ) : (
            <>
              <span
                className="index-card-datum"
                style={{ color: "var(--color-accent)" }}
              >
                {formatDate(e.election.electionDate)}
              </span>
              {e.audit?.evidence.sourceId && (
                <SourceDot
                  source={e.audit.evidence.sourceId}
                  retrievedAt={e.audit.evidence.retrievedAt}
                />
              )}
            </>
          )}
        </div>
        {hasPassed ? (
          <span className="index-card-datum index-card-datum--dim">
            {DATE_PASSED_LABEL}
          </span>
        ) : (
          !isEstimated &&
          e.audit?.sourceEventStatus && (
            <span className="index-card-datum index-card-datum--dim">
              {e.audit.sourceEventStatus === "tentative"
                ? "Tentative source date"
                : e.audit.sourceEventStatus === "source_dated"
                  ? "Source-dated; schedule not independently verified"
                  : e.audit.sourceEventStatus.replaceAll("_", " ")}
            </span>
          )
        )}
      </div>
    </article>
  );
}

function TimelineCard({ election: e }: { election: ElectionRow }) {
  const [expanded, setExpanded] = useState(true);
  const contentId = useId();
  const isLegislative =
    e.election.electionType?.toLowerCase() === "legislative";
  const dotColor = isLegislative
    ? "var(--color-branch-legislative)"
    : "var(--color-branch-executive)";
  const rowSource = e.audit?.evidence.sourceId;
  const rowRetrievedAt = e.audit?.evidence.retrievedAt;
  const results = (e as RecentElectionRow).results ?? [];
  const relatedContests = e.relatedContests ?? [];
  const hasCompiledResults =
    results.length > 0 ||
    relatedContests.some((contest) => (contest.results?.length ?? 0) > 0);

  return (
    <div
      style={{
        position: "relative",
        paddingLeft: 52,
        paddingBottom: "var(--space-7)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 14,
          top: 6,
          width: 14,
          height: 14,
          borderRadius: "50%",
          border: `2px solid ${dotColor}`,
          background: "var(--color-bg)",
          zIndex: 1,
        }}
      />

      <div
        className="cv-card"
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "var(--space-4)",
            flexWrap: "wrap",
            gap: "var(--space-3)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-3)",
            }}
          >
            <CountryFlag iso2={e.jurisdiction.iso2} size={24} decorative />
            <span
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "var(--text-20)",
                fontWeight: 400,
              }}
            >
              {e.jurisdiction.name}
            </span>
          </div>
          <span
            className="gov-badge"
            style={{
              borderRadius: 999,
              padding: "3px 10px",
              background: isLegislative
                ? "var(--color-branch-legislative-bg)"
                : "var(--color-branch-executive-bg)",
              color: dotColor,
            }}
          >
            {e.election.electionType}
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

        {/* Meta */}
        <div
          style={{
            fontFamily: "var(--font-body)",
            fontSize: "var(--text-15)",
            color: "var(--color-text-40)",
            display: "flex",
            gap: "var(--space-5)",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "var(--space-2)",
            }}
          >
            {formatDate(e.election.electionDate)}
            {rowSource && (
              <SourceDot source={rowSource} retrievedAt={rowRetrievedAt} />
            )}
          </span>
          {e.election.electoralSystem &&
            rowSource === "ipu_parline" &&
            e.eventSourceUrl && (
            <a
              href={e.eventSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontFamily: "var(--font-body)",
                fontSize: "var(--text-12)",
                color: "var(--color-text-25)",
                padding: "3px 8px",
                border: "1px solid var(--color-card-border)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              {e.election.electoralSystem}
              <SourceDot source={rowSource} retrievedAt={rowRetrievedAt} />
            </a>
          )}
        </div>

        <div id={contentId} hidden={!expanded}>
        {/* Turnout — quiet stat, tabular numerals, sourced to IDEA. */}
        {e.election.turnoutPercent != null && (
          <div style={{ marginTop: "var(--space-4)" }}>
            <div
              style={{
                fontFamily: "var(--font-body)",
                fontSize: "var(--text-12)",
                color: "var(--color-text-25)",
                textTransform: "uppercase",
                letterSpacing: "var(--tracking-wide)",
                marginBottom: "var(--space-2)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "var(--space-2)",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "var(--space-2)",
                }}
              >
                Voter Turnout
                {e.audit?.fieldEvidence.turnout && (
                  <SourceDot
                    source={e.audit.fieldEvidence.turnout.sourceId}
                    retrievedAt={e.audit.fieldEvidence.turnout.retrievedAt}
                  />
                )}
              </span>
              <span
                style={{
                  color: "var(--color-accent)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {e.election.turnoutPercent}%
              </span>
            </div>
            <div
              style={{
                height: 8,
                background: "var(--color-card-border)",
                borderRadius: "var(--radius-sm)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  borderRadius: "var(--radius-sm)",
                  transition: "width 0.6s ease",
                  width: `${e.election.turnoutPercent}%`,
                  background: `linear-gradient(90deg, var(--color-accent), ${dotColor})`,
                }}
              />
            </div>
          </div>
        )}

        {/* Results */}
        {results.length > 0 && (
          <ResultsBar
            results={results}
            countryIso2={e.jurisdiction.iso2}
          />
        )}

        {!hasCompiledResults && (
          <p className="editorial-empty">Results have not been compiled for this election.</p>
        )}

        {relatedContests.map((contest) => (
          <div key={contest.election.id} className="cv-card">
            <p>
              <strong>{contest.election.electionName ?? "Related chamber contest"}</strong>
              {" · "}{formatDate(contest.election.electionDate)}
            </p>
            {(contest.results?.length ?? 0) > 0 ? (
              <ResultsBar
                results={contest.results!}
                countryIso2={contest.jurisdiction.iso2}
              />
            ) : (
              <p className="editorial-empty">Results have not been compiled for this chamber contest.</p>
            )}
          </div>
        ))}
        </div>
      </div>
    </div>
  );
}

function ResultsBar({
  results,
  countryIso2,
}: {
  countryIso2: string | null;
  results: Array<{
    partyName: string | null;
    partyColor: string | null;
    candidateName: string | null;
    votesPercent: number | null;
    seatsWon: number | null;
    isWinner: boolean | null;
  }>;
}) {
  const usesSeats = results.some((result) => result.seatsWon != null);
  const maxValue = Math.max(
    ...results.map((result) =>
      usesSeats ? (result.seatsWon ?? 0) : (result.votesPercent ?? 0),
    ),
    1,
  );

  return (
    <div style={{ marginTop: "var(--space-5)" }}>
      {results.map((r, i) => {
        const label = r.candidateName || r.partyName || "Unknown";
        const barColor = resolvePartyColor({
          recordedColor: r.partyColor,
          partyName: r.partyName ?? r.candidateName,
          countryIso2,
          index: i,
        });
        return (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-3)",
              marginBottom: "var(--space-2)",
            }}
          >
            <span
              style={{
                fontFamily: "var(--font-body)",
                fontSize: "var(--text-14)",
                color: "var(--color-text-85)",
                flex: "0 1 45%",
                overflowWrap: "anywhere",
              }}
            >
              {label}
            </span>
            <div
              style={{
                flex: 1,
                height: 16,
                background: "var(--color-card-border)",
                borderRadius: "var(--radius-sm)",
                overflow: "hidden",
                position: "relative",
              }}
            >
              <div
                style={{
                  height: "100%",
                  borderRadius: "var(--radius-sm)",
                  transition: "width 0.6s ease",
                  width: `${((usesSeats ? (r.seatsWon ?? 0) : (r.votesPercent ?? 0)) / maxValue) * 100}%`,
                  background: barColor,
                }}
              />
            </div>
            <span
              style={{
                fontFamily: "var(--font-body)",
                fontSize: "var(--text-12)",
                color: "var(--color-text-25)",
                whiteSpace: "nowrap",
                textAlign: "right",
                flexShrink: 0,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {r.seatsWon != null
                ? seatCountLabel(r.seatsWon)
                : !usesSeats && r.votesPercent != null
                  ? `${r.votesPercent}%`
                  : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}
