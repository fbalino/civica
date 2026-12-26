import Link from "next/link";

import { ChartArrival, ChartFigure, ChartKey, Legend, Plot, PlotArea, PlotBar, PlotDiamond, PlotDot, PlotLabel, PlotLine, RowPlot } from "@/components/charts";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";
import { formatChartValue, joinWords, linearScale, placeLabels } from "@/lib/charts";
import { DATA, FactbookSource } from "./chart-data";
import type { RegistryGroup } from "./types";

const years = (value: number) => formatChartValue(value, { digits: 1, unit: "years" });

/** A form the kit does not have, put together from its parts: scales, marks and placed names. */
function LifeAndIncome() {
  const height = 300;
  const x = linearScale({ domain: [0, 80_000], ticks: 4 });
  const y = linearScale({ domain: [66, 82], axis: "y", ticks: [66, 70, 74, 78, 82] });
  const rows = DATA.southAmerica;
  const { placed, unplaced } = placeLabels(
    // Uruguay first, so that it keeps its name on a small screen.
    [...rows].sort((a, b) => Number(b.slug === "uruguay") - Number(a.slug === "uruguay")).map((row) => ({ key: row.slug, label: row.name, x: x(row.gdpPerPerson), y: y(row.lifeExpectancy), r: 5 })),
    { height },
  );
  return (
    <ChartFigure
      title="Guyana is the richest per person, and among the shortest-lived"
      description="Twelve South American states by GDP per person and life expectancy. The vertical axis starts at 66 years."
      source={FactbookSource}
      notes={
        unplaced.narrow.length > 0 ? (
          <p>
            {unplaced.wide.length > 0 ? `${joinWords(unplaced.wide)} has no room for its name. ` : null}
            On a small screen the dots of {joinWords(unplaced.narrow)} are not named. Read them by pointing, or in the table.
          </p>
        ) : undefined
      }
      table={{
        columns: [{ label: "Country" }, { label: "GDP per person (PPP)", numeric: true }, { label: "Life expectancy", numeric: true }],
        rows: rows.map((row) => ({ id: row.slug, cells: [row.name, `$${formatChartValue(row.gdpPerPerson)}`, years(row.lifeExpectancy)] })),
      }}
      marks={rows.map((row) => ({
        id: row.slug,
        title: row.name,
        rows: [
          { label: "GDP per person", value: `$${formatChartValue(row.gdpPerPerson)}` },
          { label: "Life expectancy", value: years(row.lifeExpectancy) },
        ],
      }))}
    >
      <Plot
        height={height}
        x={{ scale: x, title: "GDP per person, US dollars (PPP)", grid: true }}
        y={{ scale: y, title: "Life expectancy, years" }}
        labels={placed.map(({ key, label, ...position }) => <PlotLabel key={key} {...position}>{label}</PlotLabel>)}
      >
        {rows.map((row) => <PlotDot key={row.slug} x={x(row.gdpPerPerson)} y={y(row.lifeExpectancy)} mark={row.slug} />)}
      </Plot>
    </ChartFigure>
  );
}

const MARKS = ["Line", "Quiet line", "Measurement", "Earlier", "Forecast", "Interval", "Bar", "Not settled"];

/** Each mark once, in the place its name stands. */
function Marks() {
  const height = 120;
  const at = (i: number) => ((i + 0.5) / MARKS.length) * 100;
  const half = 40 / MARKS.length;
  const wave = (i: number) => `M${at(i) - half} 60L${at(i)} 20L${at(i) + half} 45`;
  return (
    <Plot
      height={height}
      labels={MARKS.map((name, i) => <PlotLabel key={name} x={at(i)} y={88}>{name}</PlotLabel>)}
    >
      <PlotLine d={wave(0)} />
      <PlotLine d={wave(1)} quiet />
      <PlotDot x={at(2)} y={35} />
      <PlotDot x={at(3)} y={35} hollow />
      <PlotDiamond x={at(4)} y={35} hollow />
      <PlotArea d={`M${at(5) - half} 45L${at(5) + half} 25V55L${at(5) - half} 65Z`} color="var(--interval)" />
      <PlotBar x0={at(6) - half} x1={at(6) + half} y0={10} y1={60} thickness={12} />
      <PlotBar x0={at(7) - half} x1={at(7) + half} y0={10} y1={60} thickness={12} look="outline" />
    </Plot>
  );
}

const share = linearScale({ domain: [0, 100], ticks: [0, 50, 100] });

export const figures: RegistryGroup = {
  id: "figures",
  title: "What every chart is made of",
  intro: "The frame, axes, marks, key, and motion that all charts share. Use a finished form when there is one. When there is none, build it here from these parts, and add it to the kit before a page uses it.",
  entries: [
    {
      name: "ChartFigure",
      file: "src/components/charts/ChartFigure.tsx",
      purpose: "The frame of every chart: the finding, how to read it, the drawing, its compact source row, and its table.",
      rule: "The title states the finding in a sentence. Keep short reading caveats in notes; put definitions, calculations, and method links in about (behind the info button). The compact footer row shows short publisher names, the info button when about is set, and Show as a table. Marks listed in marks can be read by pointing, tapping, or with the arrow keys, as one tab stop.",
      examples: [
        { state: "A drawing made of parts", wide: true, show: <LifeAndIncome /> },
        {
          state: "Nothing observed",
          show: (
            <ChartFigure
              title="Example: a series with no observations"
              description="What the chart would show, in the same place as on a drawn figure."
              source="Source: the publisher that was checked."
              absence={{ status: "not_observed", reason: "The publisher covers this country but has released no value for it, so nothing is drawn." }}
            />
          ),
        },
        {
          state: "Withheld, and a number Civica works out",
          show: (
            <ChartFigure
              title="Human Development Index as a position from 0 to 100"
              description="UNDP’s value multiplied by 100. A number Civica works out is marked beside its source."
              source={
                <>
                  Source: UNDP, Human Development Index.{" "}
                  <ValueOriginNote origin={{ kind: "civica_calculation", transformationId: "conditions-hdi-fixed-bound/v2" }} />
                </>
              }
              absence={{
                status: "withheld",
                reason: (
                  <>
                    This reference page leaves the values out until Civica has checked UNDP’s reuse terms.{" "}
                    <Link href="/licensing#rights-manifest">See what each source allows</Link>.
                  </>
                ),
              }}
            />
          ),
        },
      ],
    },
    {
      name: "PlotLine",
      covers: ["PlotArea", "PlotDot", "PlotDiamond", "PlotBar", "PlotAnchor", "PlotLabel"],
      file: "src/components/charts/marks.tsx",
      purpose: "The marks. One shape always means one thing.",
      rule: "Filled is a measurement, open an earlier or unsettled one, a diamond something nobody has measured yet. A bar starts at zero. Positions are 0 to 100 from a scale, sizes are pixels. PlotAnchor is not seen: it is where the crosshair stops.",
      examples: [{ state: "Every mark", wide: true, show: <Marks /> }],
    },
    {
      name: "Plot",
      file: "src/components/charts/Plot.tsx",
      purpose: "A drawing area with its axes, as wide as the space it gets.",
      rule: "Scales come from src/lib/charts. An axis that does not start at zero says so in the description. Names stand at the ends of lines instead of in a key, and move apart when they would touch.",
      examples: [
        {
          state: "Two axes, a threshold, and a name at the end of a line",
          wide: true,
          show: (
            <Plot
              height={180}
              x={{ scale: linearScale({ domain: [0, 20], ticks: [0, 10, 20] }), title: "Years after the event" }}
              y={{ scale: linearScale({ domain: [0, 100], axis: "y", ticks: [0, 50, 100] }), grid: true, title: "Share, %" }}
              endLabels={[{ key: "example", label: "Example", y: 38, color: "var(--mark)" }]}
            >
              <PlotLine d="M0 80L30 62L55 66L100 38" />
            </Plot>
          ),
        },
      ],
    },
    {
      name: "RowPlot",
      file: "src/components/charts/RowPlot.tsx",
      purpose: "One line for each thing: its name, a strip, its value.",
      rule: "Rows on one scale compare by eye. A row with its own scale prints its two ends, and the shared axis goes.",
      examples: [
        {
          state: "One shared scale, with a threshold",
          show: (
            <RowPlot
              x={{ scale: share, title: "Share, %" }}
              rule={{ at: 50, label: "Half" }}
              rows={[
                { id: "a", label: "First", value: "62%", marks: <PlotBar x0={0} x1={62} thickness={12} />, selected: true },
                { id: "b", label: "Second", value: "38%", marks: <PlotBar x0={0} x1={38} thickness={12} /> },
              ]}
            />
          ),
        },
        {
          state: "Each row with its own ends",
          show: (
            <RowPlot
              rows={[
                { id: "a", label: "Life expectancy", value: "78", ends: { start: "53", end: "86" }, marks: <PlotDot x={75} /> },
                { id: "b", label: "Literacy", value: "98%", ends: { start: "27%", end: "100%" }, marks: <PlotDot x={97} /> },
              ]}
            />
          ),
        },
      ],
    },
    {
      name: "ChartKey",
      file: "src/components/charts/Legend.tsx",
      purpose: "The small mark that ties a name in a list, a row, or a reading to its color in a drawing.",
      rule: "The only way to draw a key. It gives a pale color its edge, and lightens a dark one in the dark reading. In a figure use Legend, which prints the names too.",
      examples: [
        { state: "Beside a name", show: <div className="ds-row"><ChartKey shape="dot" color="var(--party-1)" /> Green List</div> },
        { state: "A pale color, with its edge", show: <div className="ds-row"><ChartKey color="var(--series-2)" /> Japan</div> },
        { state: "Under a name, as over the columns of a comparison", show: <><b>Uruguay</b><ChartKey shape="band" color="var(--series-1)" /></> },
      ],
    },
    {
      name: "Legend",
      file: "src/components/charts/Legend.tsx",
      purpose: "Names every color and shape in a figure.",
      rule: "Only when the marks cannot be named where they stand. A key mirrors its mark, and the hatch always means no data. With one series there is no key.",
      examples: [
        {
          state: "Every shape",
          wide: true,
          show: (
            <Legend
              items={[
                { label: "Bar", color: "var(--mark)" },
                { label: "Line", color: "var(--mark)", shape: "line" },
                { label: "Value", color: "var(--mark)", shape: "dot" },
                { label: "Earlier value", color: "var(--mark)", shape: "ring" },
                { label: "Interval", color: "var(--interval)", shape: "interval" },
                { label: "Month, not settled", color: "var(--mark)", shape: "frame" },
                { label: "Another source’s date", color: "var(--mark)", shape: "tick" },
                { label: "No data", shape: "hatch" },
                { label: "Land without a value", color: "var(--land)", shape: "outlined" },
                { label: "No class on record", shape: "gap" },
              ]}
            />
          ),
        },
        {
          state: "With a title and counts",
          wide: true,
          show: (
            <Legend
              title="Seats"
              items={[
                { label: "Green List", color: "var(--party-1)", value: 62 },
                { label: "National Union", color: "var(--party-2)", value: 48 },
              ]}
            />
          ),
        },
      ],
    },
    {
      name: "ChartArrival",
      file: "src/components/charts/arrival.tsx",
      purpose: "Lets a drawing build itself once, when it is first seen.",
      rule: "ChartFigure has it built in. Use it by itself only around a table of Sparklines. The server sends the finished drawing, so nothing waits for scripts, and with reduced motion nothing moves.",
      examples: [{ state: "Scroll down to it and it draws from the left", show: <ChartArrival><Plot height={80}><PlotLine d="M0 80L30 62L55 66L100 20" /></Plot></ChartArrival> }],
    },
  ],
};
