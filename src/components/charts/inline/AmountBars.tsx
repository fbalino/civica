import type { ReactNode } from "react";

import { ChartArrival, PlotBar } from "@/components/charts";
import { CHART_AMOUNT } from "@/lib/charts";
import type { ItemAttributes } from "./item";

export interface InlineAmount {
  name: string;
  /** As printed, with its year when the years differ. */
  text: ReactNode;
  value: number;
  /** Said after the value: "0.5% without". */
  aside?: ReactNode;
  item?: ItemAttributes;
}

interface AmountBarsProps {
  rows: readonly InlineAmount[];
  /** The end of every track. Give 100 for percentages; without it the largest amount fills the track. */
  max?: number;
  color?: string;
  /** The bar under its words, for long names in a narrow column. */
  stacked?: boolean;
}

/** Amounts under one another from a shared zero. Amounts below zero run the other way, as an outline. */
export function AmountBars({ rows, max, color = CHART_AMOUNT, stacked = false }: AmountBarsProps) {
  const values = rows.map(({ value }) => value);
  const high = Math.max(max ?? 0, ...values, 0);
  const low = Math.min(...values, 0);
  const reach = high - low || 1;
  const x = (value: number) => ((value - low) / reach) * 100;
  return (
    <ChartArrival className={stacked ? "amount-bars amount-bars--stacked" : "amount-bars"}>
      <ul>
        {rows.map(({ name, text, value, aside, item }) => (
          <li key={name} {...item}>
            <span>{name}</span>
            <svg className="chart-svg" aria-hidden="true" focusable="false">
              {low < 0 ? null : <rect className="amount-bars__track" width="100%" height="100%" />}
              <PlotBar x0={x(0)} x1={x(value)} color={color} look={value < 0 ? "outline" : "fill"} />
              {low < 0 ? <line className="amount-bars__zero" x1={`${x(0)}%`} x2={`${x(0)}%`} y1="-4" y2="150%" /> : null}
            </svg>
            <b>{text}</b>
            {aside ? <small>{aside}</small> : null}
          </li>
        ))}
      </ul>
    </ChartArrival>
  );
}
