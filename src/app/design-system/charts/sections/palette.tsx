import type { CSSProperties } from "react";

import { Legend } from "@/components/charts";
import {
  CHART_CATEGORICAL,
  CHART_CONTEXT,
  CHART_DIVERGING,
  CHART_FAINT,
  CHART_INTERVAL,
  CHART_NEUTRAL,
  CHART_PARTY,
  CHART_SELECTED,
  CHART_SEQUENTIAL,
  REGIME_CLASSES,
} from "@/lib/charts";

function Swatches({ title, use, colors }: { title: string; use: string; colors: readonly { color: string; label: string }[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <p>{use}</p>
      <ul className="chart-gallery__swatches">
        {colors.map(({ color, label }) => (
          <li key={label} style={{ "--swatch": color } as CSSProperties}>
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ul>
      <Legend items={colors.map(({ color, label }) => ({ color, label }))} />
    </div>
  );
}

const numbered = (name: string, colors: readonly string[]) => colors.map((color, i) => ({ color, label: `${name} ${i + 1}` }));

export function PaletteSection() {
  return (
    <>
      <Swatches title="Series" use="Used in this order. A ninth series joins “Other”." colors={numbered("Series", CHART_CATEGORICAL)} />
      <Swatches title="Parties" use="Largest party first." colors={numbered("Party", CHART_PARTY)} />
      <Swatches title="Regimes of the World" use="V-Dem’s four classes, and nothing else." colors={REGIME_CLASSES} />
      <Swatches title="Amounts" use="Least to most, in one hue." colors={numbered("Step", CHART_SEQUENTIAL)} />
      <Swatches
        title="Around a reference"
        use="Below and above a named value. Neither side is the good one."
        colors={CHART_DIVERGING.map((color, i) => ({ color, label: ["Far below", "Below", "At the reference", "Above", "Far above"][i] }))}
      />
      <Swatches
        title="Without identity"
        use="Most charts need only these."
        colors={[
          { color: CHART_NEUTRAL, label: "Value" },
          { color: CHART_SELECTED, label: "Selected" },
          { color: CHART_CONTEXT, label: "Context" },
          { color: CHART_FAINT, label: "Crowd behind names" },
          { color: CHART_INTERVAL, label: "Interval" },
        ]}
      />
      <div>
        <h3>Keys</h3>
        <p>A key mirrors its mark. The hatch always means no data.</p>
        <Legend
          items={[
            { label: "Bar", color: CHART_NEUTRAL },
            { label: "Line", color: CHART_NEUTRAL, shape: "line" },
            { label: "Value", color: CHART_NEUTRAL, shape: "dot" },
            { label: "Earlier value", color: CHART_NEUTRAL, shape: "ring" },
            { label: "Interval", color: CHART_INTERVAL, shape: "interval" },
            { label: "No data", shape: "hatch" },
          ]}
        />
      </div>
    </>
  );
}
