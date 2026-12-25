/**
 * Civica Index score display — Beta methodology.
 *
 * Renders a single editorial pane showing the CI score, Monte Carlo
 * neutral numeric position, uncertainty posture, and completeness flag.
 *
 * Pulse is rendered separately as named experimental dimensional deltas;
 * this component has no scalar Pulse contract.
 */

import { civicaIndex } from "@/lib/content/site-state";
import { BetaChip } from "@/components/editorial/BetaChip";
import { Tooltip } from "@/components/editorial/Tooltip";
import { ScorePosition } from "@/components/editorial/ScorePosition";
import {
  V2_DIMENSION_LABELS,
  type CIDimensionV2,
} from "@/lib/ci/dimensions-v2";

export interface CIScoreData {
  score: number;
  scoreLower: number | null;
  scoreUpper: number | null;
  completenessFlag: "full" | "partial" | "insufficient" | string | null;
  rank: number | null;
  tieCount: number | null;
  totalRanked: number | null;
  quarter: string;
  isPartial: boolean;
  missingDimensions: string[];
}

interface CIScoreDisplayProps {
  ciScore: CIScoreData | null;
  ciChangeText?: string | null;
  /**
   * Number of governance dimensions actually rendered in the breakdown.
   * Partial countries carry only 3 of the 4 headline dimensions, so the
   * footer sentence must reflect the real count rather than the static
   * `civicaIndex.dimensionCount`. Falls back to the static count when the
   * caller doesn't pass it.
   */
  dimensionCount?: number;
}

function formatQuarter(quarter: string): string {
  const match = quarter.match(/^(\d{4})-Q(\d)$/);
  if (!match) return quarter;
  return `Q${match[2]} ${match[1]}`;
}

function ProvenanceDot() {
  // CI is sourced from quarterly upstream data; "frozen" until next refresh.
  return (
    <span
      style={{
        position: "relative",
        display: "inline-flex",
        width: 12,
        height: 12,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      <span
        style={{
          position: "relative",
          width: 8,
          height: 8,
          borderRadius: "var(--radius-mark)",
          background: "var(--source-frozen)",
          boxShadow: "0 0 0 1px color-mix(in oklab, var(--status-warning) 28%, transparent)",
        }}
      />
    </span>
  );
}

function ScorePane({
  title,
  chip,
  scoreLabel,
  scoreValue,
  scoreValueNumber,
  scoreLower,
  scoreUpper,
  intervalLine,
  secondaryLine,
  footer,
}: {
  title: string;
  chip: string;
  scoreLabel: string;
  scoreValue: string;
  scoreValueNumber: number | null;
  scoreLower: number | null;
  scoreUpper: number | null;
  intervalLine: string | null;
  secondaryLine: string;
  footer: string;
}) {
  return (
    <div
      style={{
        background: "var(--surface-raised)",
        padding: "var(--s-6) var(--s-6) var(--s-6)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--s-4)",
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--s-3)",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "var(--s-2)",
            minWidth: 0,
          }}
        >
          <ProvenanceDot />
          <span
            style={{
              fontWeight: "var(--weight-label)",
              fontSize: "var(--text-12)",
              color: "var(--ink-3)",
            }}
          >
            {title}
          </span>
          {civicaIndex.status === "beta" ? (
            <Tooltip content="Methodology under active revision. See /civica-index/methodology for details.">
              <BetaChip aria-label="Beta — methodology under active revision" />
            </Tooltip>
          ) : null}
        </div>
        <span
          style={{
            fontWeight: "var(--weight-label)",
            fontSize: "var(--text-12)",
            letterSpacing: 0,
            color: "var(--ink-3)",
            padding: "var(--s-1) var(--s-2)",
            border: "1px solid var(--rule-hair)",
            background: "var(--surface-page)",
            whiteSpace: "nowrap",
          }}
        >
          {chip}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: "var(--s-2)", flexWrap: "wrap" }}>
        <span
          style={{
            fontWeight: "var(--weight-text)",
            fontSize: "clamp(64px, 11vw, 88px)",
            letterSpacing: "-0.03em",
            lineHeight: 1,
            color: "var(--ink-1)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {scoreValue}
        </span>
        <span
          style={{
            fontWeight: "var(--weight-label)",
            fontSize: "var(--text-13)",
            color: "var(--ink-3)",
          }}
        >
          {scoreLabel}
        </span>
      </div>

      {/* Bounds render only for archived rows that actually carry them. */}
      {intervalLine ? (
        <span
          style={{
            fontWeight: "var(--weight-label)",
            fontSize: "var(--text-13)",
            color: "var(--ink-2)",
            marginTop: -4,
          }}
        >
          {intervalLine}
        </span>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--s-3)",
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontWeight: "var(--weight-label)",
              fontSize: "var(--text-12)",
              color: "var(--ink-2)",
            }}
          >
            {scoreValueNumber != null
              ? "Research estimate · no country grade"
              : "No score yet"}
          </span>
          <span
            style={{
              fontWeight: "var(--weight-label)",
              fontSize: "var(--text-12)",
              color: "var(--ink-3)",
            }}
          >
            {secondaryLine}
          </span>
        </div>

        <ScorePosition
          value={scoreValueNumber}
          lower={scoreLower}
          upper={scoreUpper}
          label={title}
          compact
        />
      </div>

      <p
        style={{
          margin: 0,
          fontSize: "var(--text-14)",
          lineHeight: "var(--lead-text)",
          color: "var(--ink-3)",
        }}
      >
        {footer}
      </p>
    </div>
  );
}

export function CIScoreDisplay({
  ciScore,
  ciChangeText,
  dimensionCount,
}: CIScoreDisplayProps) {
  // Prefer the caller's rendered-dimension count; fall back to the static
  // count when it's absent or 0 (never print "Composite of 0 dimensions").
  const dimCount =
    dimensionCount && dimensionCount > 0
      ? dimensionCount
      : civicaIndex.dimensionCount;
  const ciIntervalLine =
    ciScore && ciScore.scoreLower != null && ciScore.scoreUpper != null
      ? `Archived input-variation range: ${ciScore.scoreLower}–${ciScore.scoreUpper}`
      : null;
  const missingDimensionLabels = (ciScore?.missingDimensions ?? []).map(
    (dimension) =>
      V2_DIMENSION_LABELS[dimension as CIDimensionV2] ??
      dimension.replaceAll("_", " "),
  );

  const ciFooter = ciScore
    ? [
        ciScore.rank && ciScore.totalRanked
          ? `${(ciScore.tieCount ?? 1) > 1 ? "Shared rank" : "Rank"} ${ciScore.rank} of ${ciScore.totalRanked}.`
          : null,
        `Composite of ${dimCount} governance dimensions.`,
        ciScore.completenessFlag === "partial"
          ? `Partial — missing ${missingDimensionLabels.join(", ")}. Not directly comparable with full estimates as if coverage were equal.`
          : "Updated quarterly.",
      ]
        .filter(Boolean)
        .join(" ")
    : "Composite score not available yet.";

  return (
    <section
      aria-label="Civica Index score"
      style={{
        border: "1px solid var(--rule-hair)",
        overflow: "hidden",
        marginBottom: "var(--s-6)",
      }}
    >
      <ScorePane
        title="Civica Index"
        chip={ciScore ? `CI · ${formatQuarter(ciScore.quarter)}${civicaIndex.status === "beta" ? " (Beta)" : ""}` : "CI · Pending"}
        scoreLabel="/ 100"
        scoreValue={ciScore ? Math.round(ciScore.score).toString() : "—"}
        scoreValueNumber={ciScore?.score ?? null}
        scoreLower={ciScore?.scoreLower ?? null}
        scoreUpper={ciScore?.scoreUpper ?? null}
        intervalLine={ciIntervalLine}
        secondaryLine={ciChangeText ?? (ciScore?.completenessFlag === "partial" ? "Partial" : "Quarterly cadence")}
        footer={ciFooter}
      />
    </section>
  );
}
