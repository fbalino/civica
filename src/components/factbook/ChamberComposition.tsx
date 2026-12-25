import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";
import { seatShareBase } from "@/lib/legislatures/composition";
import {
  absoluteMajorityThreshold,
  holdsAbsoluteMajority,
} from "@/lib/legislatures/majority";

/**
 * Composition summary that sits ABOVE the canonical hemicycle for one chamber.
 *
 * Two source-backed blocks, each rendered only when its data exists:
 *
 *  1. A governing-parties bar, ONLY when the chamber has recorded governing
 *     parties (9 chambers today). It sets their seats against the rest and
 *     states whether they hold a majority. The rest is never called
 *     opposition, because no source records that. Skipped otherwise.
 *
 *  2. A "concentration" read — the largest party's share and the combined
 *     share of the top two parties. These are pure arithmetic over the seat
 *     counts that every party row already carries, so they're always honest.
 *
 * No invented totals: when `chamber.total` is 0 or parties are absent the
 * component returns null and the parent simply shows the hemicycle alone.
 */

interface ChamberCompositionProps {
  chamber: LegislatureChamber;
}

function fmtPct(n: number): string {
  return `${n.toFixed(1)}%`;
}

export function ChamberComposition({ chamber }: ChamberCompositionProps) {
  // The chamber's recorded size sets the majority line; shares are measured
  // against the seats actually reported when overhang seats exceed it.
  const majorityBase = chamber.total;
  const total = seatShareBase(
    chamber.total,
    chamber.parties.reduce((sum, p) => sum + p.seats, 0),
  );
  if (total <= 0 || chamber.parties.length === 0) return null;

  const sorted = [...chamber.parties].sort((a, b) => b.seats - a.seats);
  const largest = sorted[0];
  const second = sorted[1];
  const largestShare = (largest.seats / total) * 100;
  const topTwoShare =
    ((largest.seats + (second?.seats ?? 0)) / total) * 100;
  // Shared absolute-majority helper (src/lib/legislatures/majority.ts), also
  // used by the canonical hemicycle, so one chamber shows one majority number.
  const majorityLine = absoluteMajorityThreshold(majorityBase);

  const governing = chamber.parties.filter((p) =>
    chamber.governingPartyIds.includes(p.id),
  );
  const coalitionSeats =
    governing.length > 0
      ? governing.reduce((sum, p) => sum + p.seats, 0)
      : null;
  const coalitionShare =
    coalitionSeats != null ? (coalitionSeats / total) * 100 : null;
  const hasMajority =
    coalitionSeats != null
      ? holdsAbsoluteMajority(coalitionSeats, majorityBase)
      : null;

  return (
    <div className="chamber-comp">
      {coalitionSeats != null && coalitionShare != null && (
        <div className="chamber-comp-balance">
          <div className="chamber-comp-balance-head">
            <span className="chamber-comp-balance-label">
              Recorded governing parties
            </span>
            <span
              className={`chamber-comp-majority${
                hasMajority ? " is-maj" : " is-min"
              }`}
            >
              {hasMajority ? "Working majority" : "No single-bloc majority"}
            </span>
          </div>
          <div
            className="chamber-comp-bar"
            role="img"
            aria-label={`Recorded governing parties hold ${coalitionSeats} of ${total} seats (${fmtPct(
              coalitionShare
            )}).${majorityLine != null ? ` Majority line at ${majorityLine}.` : ""}`}
          >
            <div
              className="chamber-comp-bar-gov"
              style={{ width: `${coalitionShare.toFixed(2)}%` }}
            />
            {majorityLine != null && (
              <div
                className="chamber-comp-bar-maj"
                style={{ left: `${((majorityLine / total) * 100).toFixed(2)}%` }}
                aria-hidden="true"
              />
            )}
          </div>
          <div className="chamber-comp-balance-legend">
            <span className="chamber-comp-leg chamber-comp-leg--gov">
              In government
              <strong>
                {coalitionSeats} · {fmtPct(coalitionShare)}
              </strong>
              {governing.length > 1 && (
                <span className="chamber-comp-leg-sub">
                  {governing.length} parties
                </span>
              )}
            </span>
            <span className="chamber-comp-leg chamber-comp-leg--opp">
              Government status not recorded
              <strong>
                {total - coalitionSeats} · {fmtPct(100 - coalitionShare)}
              </strong>
            </span>
          </div>
        </div>
      )}

      <div className="chamber-comp-concentration">
        <div className="chamber-comp-conc-cell">
          <span className="chamber-comp-conc-key">Largest party</span>
          <span className="chamber-comp-conc-val">{largest.name}</span>
          <span className="chamber-comp-conc-sub">
            {largest.seats} seats · {fmtPct(largestShare)}
          </span>
        </div>
        {second && (
          <div className="chamber-comp-conc-cell">
            <span className="chamber-comp-conc-key">Top two combined</span>
            <span className="chamber-comp-conc-val">{fmtPct(topTwoShare)}</span>
            <span className="chamber-comp-conc-sub">
              {largest.seats + second.seats} of {total} seats
            </span>
          </div>
        )}
        <div className="chamber-comp-conc-cell">
          <span className="chamber-comp-conc-key">Majority line</span>
          <span className="chamber-comp-conc-val">{majorityLine ?? "—"}</span>
          <span className="chamber-comp-conc-sub">of {majorityBase} seats</span>
        </div>
      </div>
    </div>
  );
}
