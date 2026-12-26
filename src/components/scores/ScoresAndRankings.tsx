/**
 * `<ScoresAndRankings>` — two publisher measures in Civica's
 * frozen release, folded under the published scales on a country’s "Among all states" tab
 * (CLM-020, publisher-attribution/v1).
 *
 * A server-rendered `DataTable` of the two publisher measures held in the
 * frozen Civica Index release, with three columns:
 *   - Measure: the publisher measure plus a chip naming the Civica release
 *     that holds the row;
 *   - Value: the publisher's own figure (V-Dem 0.769) or the Freedom House
 *     status with its edition ("Free · Freedom in the World 2024"). A value
 *     produced by applying the publisher's published rule carries a
 *     `ValueOriginNote`;
 *   - Observation year: the year the publisher's figure describes, with a
 *     `SourceDot` naming the manifest retrieval time and the publisher edition.
 *
 * The table carries no Civica calculation: no rescale, rank, trend, or
 * composite. Styling comes from the canonical `DataTable`, `Chip`,
 * `ValueOriginNote`, and `SourceDot` primitives (no local CSS). The two
 * "temporarily unavailable" banners keep a query outage distinct from an empty
 * result.
 */

import type { ReactNode } from "react";

import { Table } from "@/components/editorial/DataTable";
import { SourceDot } from "@/components/SourceDot";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";
import { scoreFreshnessPresentation } from "@/components/scores/freshness-label";
import type { ScoreRow } from "@/lib/ci/publisher-scores";
import { getScoresForJurisdiction } from "@/lib/db/queries-scores";
import {
  databaseFailureAbortsRender,
  rethrowDatabaseFailure,
} from "@/lib/platform/cached-render";
import { Tag } from "@/components/editorial/Tag";
import { Notice, EmptyState } from "@/components/editorial/Notice";

export interface ScoresAndRankingsProps {
  /** The jurisdiction's id. */
  jurisdictionId: string;
  /** Country name — used in empty-state copy. */
  countryName: string;
  /** Pre-fetched rows. When present the component skips the DB call; null
   *  means the query was unavailable. */
  rows?: ScoreRow[] | null;
  /** The numbered note of each source, by its id, on a page that lists its sources at the foot. */
  marks?: Readonly<Record<string, ReactNode>>;
}

export async function ScoresAndRankings({
  jurisdictionId,
  countryName,
  rows: prefetched,
  marks,
}: ScoresAndRankingsProps) {
  if (prefetched === null) {
    return (
      <Notice tone="warning">
        Source-native score records are temporarily unavailable. Civica is not
        treating this as evidence that {countryName} has no published measures.
      </Notice>
    );
  }
  let rows: ScoreRow[];
  if (prefetched !== undefined) {
    rows = prefetched;
  } else {
    try {
      rows = await getScoresForJurisdiction(jurisdictionId, {
        throwOnError: databaseFailureAbortsRender(),
      });
    } catch (error) {
      // A failed read aborts the cached render (PLT-033).
      rethrowDatabaseFailure(error);
      return (
        <Notice tone="warning">
          Source-native score records are temporarily unavailable. Civica is
          not treating this as evidence that {countryName} has no published
          measures.
        </Notice>
      );
    }
  }

  return <ScoresAndRankingsView rows={rows} countryName={countryName} marks={marks} />;
}

/** Pure presentational table; server-renderable without a database. */
export function ScoresAndRankingsView({
  rows,
  countryName,
  marks,
}: {
  rows: readonly ScoreRow[];
  countryName: string;
  marks?: ScoresAndRankingsProps["marks"];
}) {
  if (rows.length === 0) {
    return (
      <EmptyState title={`Civica’s frozen release holds no V-Dem or Freedom House row for ${countryName}.`}>
        <p>This is a coverage state, not a judgment about the country.</p>
      </EmptyState>
    );
  }

  return (
    <Table
      compact
      aria-label={`Publisher measures for ${countryName}`}
    >
      <thead>
        <tr>
          <th scope="col">Measure</th>
          <th scope="col">Value</th>
          <th scope="col" className="num">
            Observation year
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const freshness = scoreFreshnessPresentation(row);
          return (
            <tr key={row.id}>
              <th scope="row">
                {row.label}{" "}
                <Tag
                  aria-label={freshness.ariaLabel}
                >
                  {freshness.label}
                </Tag>
              </th>
              <td>
                {row.scoreFormatted}
                <ValueOriginNote origin={row.valueOrigin} />
              </td>
              <td className="num">
                {row.observationPeriod}{" "}
                {marks?.[row.source] ?? (
                  <SourceDot
                    source={row.source}
                    retrievedAt={row.retrievedAt}
                    upstreamVintage={`${row.publisherEdition}, ${row.observationPeriodLabel}`}
                  />
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
