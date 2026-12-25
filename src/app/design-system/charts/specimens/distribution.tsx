import { ChartFigure, Legend, Plot, PlotDot, PlotLabel } from "@/components/charts";
import {
  CHART_CONTEXT,
  CHART_SELECTED,
  formatChartValue,
  linearScale,
  placeLabels,
  responsiveSwarm,
} from "@/lib/charts";
import { DATA, FactbookSource } from "./data";

const years = (value: number) => formatChartValue(value, { digits: 1, unit: "years" });

function SwarmSpecimen() {
  const x = linearScale({ domain: [50, 90], ticks: [50, 60, 70, 80, 90] });
  const countries = DATA.lifeExpectancy.map(([slug, name, , value]) => ({ slug: String(slug), name: String(name), value: Number(value) }));
  countries.sort((a, b) => a.value - b.value);
  const r = 4;
  const { wide, narrow } = responsiveSwarm(countries.map(({ slug, value }) => ({ key: slug, at: x(value), r })));
  return (
    <div className="chart-gallery__wide">
      <ChartFigure
        title="Uruguayans live longer than people in most countries"
        description="Life expectancy at birth. Each dot is one of 190 sovereign states. Height carries no meaning, it only keeps dots apart."
        source={FactbookSource}
        legend={
          <Legend
            items={[
              { label: "Uruguay", color: CHART_SELECTED, shape: "dot", value: years(countries.find(({ slug }) => slug === "uruguay")?.value ?? NaN) },
              { label: "Other states", color: CHART_CONTEXT, shape: "dot" },
            ]}
          />
        }
        notes={<p>Four of the 194 sovereign states have no figure in this archive.</p>}
        table={{
          columns: [{ label: "Country" }, { label: "Life expectancy", numeric: true }],
          rows: countries.map(({ slug, name, value }) => ({ id: slug, cells: [name, years(value)] })),
        }}
        marks={countries.map(({ slug, name, value }) => ({ id: slug, title: name, rows: [{ label: "Life expectancy", value: years(value) }] }))}
      >
        <Plot height={wide.height} heightNarrow={narrow.height} x={{ scale: x, title: "Years", grid: true }}>
          {countries.map(({ slug, value }) => (
            <PlotDot
              key={slug}
              x={x(value)}
              y={wide.y.get(slug)}
              yNarrow={narrow.y.get(slug)}
              r={r}
              color={slug === "uruguay" ? CHART_SELECTED : CHART_CONTEXT}
              mark={slug}
            />
          ))}
        </Plot>
      </ChartFigure>
    </div>
  );
}

function ScatterSpecimen() {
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
          <p>On a small screen some dots are not named: {unplaced.narrow.join(", ")}. Tap a dot to read it.</p>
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

export function DistributionSpecimens() {
  return (
    <>
      <SwarmSpecimen />
      <ScatterSpecimen />
    </>
  );
}
