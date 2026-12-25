import { ChartFigure, Plot, PlotDot, PlotLabel } from "@/components/charts";
import { formatChartValue, joinWords, linearScale, placeLabels } from "@/lib/charts";
import { DATA, FactbookSource } from "./data";

const years = (value: number) => formatChartValue(value, { digits: 1, unit: "years" });

/** A form the kit does not have, put together from its parts: scales, marks and placed names. */
export function ComposedSection() {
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
