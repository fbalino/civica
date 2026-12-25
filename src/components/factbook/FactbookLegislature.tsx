import { Fragment } from "react";
import { getLegislatureForJurisdiction } from "@/lib/factbook/legislature";
import { getLegislatureContext } from "@/lib/db/queries-legislature";
import { SourceDot } from "@/components/SourceDot";
import { sourceLabel } from "@/lib/data/sources";
import { Banner } from "@/components/editorial/Banner";
import { DataTable } from "@/components/editorial/DataTable";
import { ResearchVisualizationDisclosure } from "@/components/research/ResearchVisualizationDisclosure";
import { seatShareBase } from "@/lib/legislatures/composition";
import { DATE_PASSED_LABEL } from "@/lib/elections/date-status";
import {
  attributeSeats,
  UNATTRIBUTED_SEAT_LABEL,
} from "@/lib/legislatures/seat-attribution";
import { FactbookLegislatureChart } from "./FactbookLegislatureChart";
import "./legislature.css";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";

export interface FactbookLegislatureProps {
  jurisdictionId: string;
  countryName: string;
}

function calendarDateLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  });
}

/**
 * Factbook Legislature section (deepened Civica Data tab).
 *
 * Server component. Fetches chamber composition from the same
 * `governmentBodies` + `legislatureParties` tables that power the atlas
 * Chamber tab, PLUS a supplementary context query
 * (`getLegislatureContext`) for source-backed extras: electoral system,
 * turnout, and election dates.
 *
 * Layout around the canonical hemicycle:
 *   1. Key-facts strip — composition shape + how the legislature is elected.
 *      Each cell renders only when its datum exists (no fabricated values).
 *   2. Per chamber: <FactbookLegislatureChart> (the canonical hemicycle),
 *      wrapped by a composition summary (gov/opposition bar when flagged) and
 *      followed by the sortable Party Browser.
 *
 * Returns `null` when the country has no legislative bodies (Vatican,
 * absolute monarchies with no legislature ingested) so the parent
 * orchestrator hides the section entirely.
 */
export async function FactbookLegislature({
  jurisdictionId,
  countryName,
}: FactbookLegislatureProps) {
  const [dataResult, contextResult] = await Promise.allSettled([
    getLegislatureForJurisdiction(jurisdictionId),
    getLegislatureContext(jurisdictionId),
  ]);
  // A failed read aborts the cached render (PLT-033); the unavailable states
  // below render only without a configured database.
  if (dataResult.status === "rejected") rethrowDatabaseFailure(dataResult.reason);
  if (contextResult.status === "rejected") {
    rethrowDatabaseFailure(contextResult.reason);
  }
  const compositionUnavailable = dataResult.status === "rejected";
  const electionContextUnavailable = contextResult.status === "rejected";
  const data = dataResult.status === "fulfilled" ? dataResult.value : null;
  const context =
    contextResult.status === "fulfilled" ? contextResult.value : null;

  const isBicameral = Boolean(data?.upper);
  const lowerLabel = isBicameral ? "Lower house" : "Legislature";

  const facts = context?.keyFacts;
  const structureLabel = isBicameral ? "Bicameral" : "Unicameral";
  const chamberCount = isBicameral ? "Two chambers" : "One chamber";
  const chambers = data
    ? [data.lower, ...(data.upper ? [data.upper] : [])]
    : [];
  const totalSeatsAcross = chambers.reduce((sum, c) => sum + c.total, 0);
  // Chambers of one country can come from different publishers.
  const compositionSources = [
    ...new Map(
      chambers.flatMap((c) => (c.source ? [[c.source.id, c.source]] : [])),
    ).values(),
  ];

  // Build the key-facts strip from whatever is genuinely available.
  const keyFactCells: Array<{
    key: string;
    val: string;
    sub?: string;
  }> = [];
  if (data) {
    keyFactCells.push({
      key: "Structure",
      val: structureLabel,
      sub: chamberCount,
    });
    keyFactCells.push({
      key: "Total seats",
      val: totalSeatsAcross > 0 ? String(totalSeatsAcross) : "—",
      sub: isBicameral ? "across both chambers" : undefined,
    });
  }

  if (facts?.electoralSystem) {
    keyFactCells.push({
      key: "Electoral system",
      val: facts.electoralSystem,
      sub: facts.lastElectionYear
        ? `as of ${facts.lastElectionYear}`
        : undefined,
    });
  }

  if (facts?.turnoutPercent != null) {
    keyFactCells.push({
      key: "Last turnout",
      val: `${facts.turnoutPercent.toFixed(1)}%`,
      sub: facts.lastElectionYear ?? undefined,
    });
  }

  if (facts?.passedElectionDate) {
    keyFactCells.push({
      key: "Election dated",
      val: calendarDateLabel(facts.passedElectionDate),
      sub: `${DATE_PASSED_LABEL}; seats shown may predate it`,
    });
  }

  if (facts?.nextElectionYear) {
    keyFactCells.push({
      key:
        facts.nextElectionBasis === "term_projection"
          ? "Election due estimate"
          : "Future election date",
      val: facts.nextElectionYear,
      sub:
        facts.nextElectionBasis === "term_projection"
          ? "term-length projection"
          : facts.nextElectionStatus === "tentative"
            ? "tentative source date; schedule not independently verified"
            : "source-dated; schedule not independently verified",
    });
  } else if (facts?.lastElectionYear) {
    keyFactCells.push({
      key: "Last election",
      val: facts.lastElectionYear,
      sub: facts.passedElectionDate
        ? "most recent legislative on record"
        : "most recent legislative",
    });
    keyFactCells.push({
      key: "Future election timing",
      val: "Not available",
      sub: "no qualified source date or term-length projection",
    });
  }

  if (facts?.lastElectionResultsStatus) {
    keyFactCells.push({
      key: "Compiled results",
      val:
        facts.lastElectionResultsStatus === "compiled"
          ? "Available"
          : "Not compiled",
      sub: facts.lastElectionName ?? undefined,
    });
  }

  return (
    <div className="factbook-legislature">
      <Banner variant="info">
        Election dates are calendar dates. No time of day or source timezone is
        recorded.
      </Banner>
      {compositionUnavailable ? (
        <Banner variant="warn">
          Chamber composition is temporarily unavailable.
        </Banner>
      ) : !data ? (
        <Banner variant="info">
          No chamber composition is available for {countryName}.
        </Banner>
      ) : null}
      {electionContextUnavailable ? (
        <Banner variant="warn">
          Qualified election context is temporarily unavailable.
        </Banner>
      ) : !facts?.lastElectionYear ? (
        <Banner variant="info">
          No qualified legislative election record is available in this audited
          release.
        </Banner>
      ) : null}
      {/* Key-facts strip — composition + how the legislature is elected. */}
      {keyFactCells.length > 0 && (
        <div className="legislature-keyfacts">
          <div className="legislature-keyfacts-grid">
            {keyFactCells.map((cell) => (
              <div className="legislature-keyfact" key={cell.key}>
                <span className="legislature-keyfact-key">{cell.key}</span>
                <span className="legislature-keyfact-val">{cell.val}</span>
                {cell.sub && (
                  <span className="legislature-keyfact-sub">{cell.sub}</span>
                )}
              </div>
            ))}
          </div>
          <div className="legislature-keyfacts-source">
            {compositionSources.map((source) => (
              <Fragment key={source.id}>
                <SourceDot
                  source={source.id}
                  retrievedAt={source.retrievedAt}
                />
                <span className="legislature-keyfacts-source-label">
                  Composition · {sourceLabel(source.id)}
                </span>
              </Fragment>
            ))}
            {facts?.electoralSystem && context?.systemEvidence && (
              <>
                <SourceDot
                  source={context.systemEvidence.sourceId}
                  retrievedAt={context.systemEvidence.retrievedAt}
                />
                <span className="legislature-keyfacts-source-label">
                  Electoral system
                </span>
              </>
            )}
            {context?.electionEvidence && (
              <>
                <SourceDot
                  source={context.electionEvidence.sourceId}
                  retrievedAt={context.electionEvidence.retrievedAt}
                />
                <span className="legislature-keyfacts-source-label">
                  Election timing
                </span>
              </>
            )}
            {context?.turnoutEvidence && (
              <>
                <SourceDot
                  source={context.turnoutEvidence.sourceId}
                  retrievedAt={context.turnoutEvidence.retrievedAt}
                />
                <span className="legislature-keyfacts-source-label">
                  Turnout
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {data && (
        <FactbookLegislatureChart
          chamber={data.lower}
          houseLabel={lowerLabel}
          countryName={countryName}
        />
      )}

      {data?.upper && (
        <>
          <div
            className="factbook-legislature-divider"
            role="separator"
            aria-label="Upper house"
          >
            <span className="factbook-legislature-divider-label">
              Upper house
            </span>
          </div>
          <FactbookLegislatureChart
            chamber={data.upper}
            houseLabel="Upper house"
            countryName={countryName}
          />
        </>
      )}

      {data ? (
        <ResearchVisualizationDisclosure
          title="Legislature composition"
          description="The hemicycle is a visual reading of the exact chamber-party rows in the table below. Seats the source does not assign to a party are drawn as open neutral seats and listed as “No party reported”; they never take a party colour. Party browser controls provide a second native-document route to the same composition."
          sources={compositionSources.map((source) => ({
            id: source.id,
            label: `${sourceLabel(source.id)} party seats`,
            retrievedAt: source.retrievedAt,
          }))}
          missingData="A chamber whose stored party rows cannot be its current membership is drawn in neutral seats with the reason. A chamber with no recorded parties says so; neither implies zero seats."
          dataAccess={{
            kind: "withheld",
            reason:
              "Composition-row downloads remain unavailable until the source-specific redistribution terms are verified.",
          }}
          tableLabel="Show legislature composition table"
        >
          <DataTable aria-label={`${countryName} legislature composition data table`}>
            <thead>
              <tr>
                <th scope="col">Chamber</th>
                <th scope="col">Party</th>
                <th scope="col">Seats</th>
                <th scope="col">Seat share</th>
                <th scope="col">Government status</th>
              </tr>
            </thead>
            <tbody>
              {chambers.flatMap((chamber) => {
                if (chamber.withheldReason) {
                  return [
                    <tr key={`${chamber.id}-withheld`}>
                      <th scope="row">{chamber.name}</th>
                      <td>Not shown</td>
                      <td>{chamber.total}</td>
                      <td colSpan={2}>{chamber.withheldReason}</td>
                    </tr>,
                  ];
                }
                const { unattributedSeats, reportedPartySeats } =
                  attributeSeats(chamber.total, chamber.parties);
                const shareBase = seatShareBase(
                  chamber.total,
                  reportedPartySeats,
                );
                const share = (seats: number) =>
                  shareBase > 0
                    ? `${((seats / shareBase) * 100).toFixed(1)}%`
                    : "Not recorded";
                const partyRows = chamber.parties.map((party) => (
                  <tr key={`${chamber.id}-${party.id}`}>
                    <th scope="row">{chamber.name}</th>
                    <td>{party.name}</td>
                    <td>{party.seats}</td>
                    <td>{share(party.seats)}</td>
                    <td>
                      {chamber.governingPartyIds.includes(party.id)
                        ? "In government"
                        : "Not recorded"}
                    </td>
                  </tr>
                ));
                if (unattributedSeats === 0) return partyRows;
                return [
                  ...partyRows,
                  <tr key={`${chamber.id}-unattributed`}>
                    <th scope="row">{chamber.name}</th>
                    <td>{UNATTRIBUTED_SEAT_LABEL}</td>
                    <td>{unattributedSeats}</td>
                    <td>{share(unattributedSeats)}</td>
                    <td>Not recorded</td>
                  </tr>,
                ];
              })}
            </tbody>
          </DataTable>
        </ResearchVisualizationDisclosure>
      ) : null}
    </div>
  );
}
