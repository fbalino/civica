import type { ReactNode } from "react";

import { ChartArrival, PlotBar } from "@/components/charts";
import { CHART_PARTY, formatChartValue } from "@/lib/charts";
import { absoluteMajorityThreshold } from "@/lib/legislatures/majority";
import { round2 } from "@/lib/charts/measure";

interface SeatMeterProps {
  /** The chamber, or whatever holds the seats. */
  name: ReactNode;
  held: number;
  total: number;
  /** The party's own color on this page. Default: the first party slot. */
  color?: string;
  /** Seats without a party on record could close the gap, so nothing is said of a majority. */
  open?: boolean;
}

/**
 * One party's seats in one chamber, against the line where a majority begins.
 * The words beside it say the same: "48 of 99, 50 needed". Where seats without a
 * party could change that, both keep to the seats held.
 */
export function SeatMeter({ name, held, total, color = CHART_PARTY[0], open = false }: SeatMeterProps) {
  const needed = absoluteMajorityThreshold(total);
  if (needed === null || held < 0 || held > total) throw new RangeError(`${held} of ${total} seats cannot be drawn`);
  const line = round2((needed / total) * 100);
  return (
    <ChartArrival className="seat-meter">
      <div className="seat-meter__words">
        <span>{name}</span>
        <span>
          <b>{formatChartValue(held)}</b> of {formatChartValue(total)}
          {open ? null : <span className="seat-meter__needed">, {formatChartValue(needed)} needed</span>}
        </span>
      </div>
      <svg className="chart-svg seat-meter__bar" aria-hidden="true" focusable="false">
        <rect className="amount-bars__track" width="100%" height="100%" />
        <PlotBar x0={0} x1={(held / total) * 100} color={color} />
        {open ? null : <line className="seat-meter__line" x1={`${line}%`} x2={`${line}%`} y1="-4" y2="150%" data-enter="fade" />}
      </svg>
    </ChartArrival>
  );
}
