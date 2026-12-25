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
          borderRadius: "999px",
          background: "var(--color-source-frozen)",
          boxShadow: "0 0 0 1px color-mix(in oklab, var(--color-status-warning) 28%, transparent)",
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
        background: "var(--color-surface-secondary)",
        padding: "28px 28px 24px",
        display: "flex",
        flexDirection: "column",
        gap: 16,
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            minWidth: 0,
          }}
        >
          <ProvenanceDot />
          <span
            style={{
              fontFamily: "var(--font-body)",
              fontWeight: "var(--font-weight-medium)",
              fontSize: "var(--text-12)",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "var(--color-text-muted)",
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
            fontFamily: "var(--font-body)",
            fontWeight: 500,
            fontSize: "var(--text-12)",
            letterSpacing: 0,
            color: "var(--color-text-muted)",
            padding: "4px 8px",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--color-border-default)",
            background: "var(--color-surface-primary)",
            whiteSpace: "nowrap",
          }}
        >
          {chip}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span
          style={{
            fontFamily: "var(--font-heading)",
            fontWeight: 400,
            fontSize: "clamp(64px, 11vw, 88px)",
            letterSpacing: "-0.03em",
            lineHeight: 0.88,
            color: "var(--color-text-primary)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {scoreValue}
        </span>
        <span
          style={{
            fontFamily: "var(--font-body)",
            fontWeight: "var(--font-weight-medium)",
            fontSize: "var(--text-13)",
            color: "var(--color-text-muted)",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {scoreLabel}
        </span>
      </div>

      {/* Bounds render only for archived rows that actually carry them. */}
      {intervalLine ? (
        <span
          style={{
            fontFamily: "var(--font-body)",
            fontWeight: "var(--font-weight-medium)",
            fontSize: "var(--text-13)",
            color: "var(--color-text-tertiary)",
            letterSpacing: "0.05em",
            marginTop: -4,
          }}
        >
          {intervalLine}
        </span>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-body)",
              fontWeight: "var(--font-weight-medium)",
              fontSize: "var(--text-12)",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--color-text-tertiary)",
            }}
          >
            {scoreValueNumber != null
              ? "Research estimate · no country grade"
              : "No score yet"}
          </span>
          <span
            style={{
              fontFamily: "var(--font-body)",
              fontWeight: "var(--font-weight-medium)",
              fontSize: "var(--text-12)",
              color: "var(--color-text-muted)",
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
          fontFamily: "var(--font-body, var(--font-body))",
          fontSize: "var(--text-14)",
          lineHeight: "var(--leading-relaxed)",
          color: "var(--color-text-muted)",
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
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-sm)",
        overflow: "hidden",
        boxShadow: "var(--shadow-hard-lg)",
        marginBottom: 24,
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
