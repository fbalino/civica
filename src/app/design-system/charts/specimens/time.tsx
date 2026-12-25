import Link from "next/link";

import { ChartFigure, Legend, Plot, PlotAnchor, PlotDot, PlotLine, type ChartMark } from "@/components/charts";
import {
  assignColors,
  chartDateInterval,
  formatChartDate,
  formatChartValue,
  linearScale,
  linePath,
  responsiveSwarm,
  timeScale,
} from "@/lib/charts";
import { CAPTURED, DATA, ruleOfLaw, WgiSource, WGI_RANGE } from "./data";

const two = (value: number) => formatChartValue(value, { digits: 2, signed: true });

const SHOWN = ["uruguay", "chile", "brazil", "venezuela"];
const lines = SHOWN.map((slug) => ruleOfLaw.find((country) => country.slug === slug)).filter((country) => country !== undefined);
const colors = assignColors(SHOWN);
const years = lines[0].years.map(({ year }) => year);

const yearTable = (countries: typeof lines) => ({
  columns: [{ label: "Year" }, ...countries.map(({ name }) => ({ label: name, numeric: true }))],
  rows: years.map((year) => ({
    id: String(year),
    cells: [year, ...countries.map((country) => two(country.years.find((row) => row.year === year)?.value ?? NaN))],
  })),
});

function LineSpecimen() {
  const x = timeScale({ domain: [1996, 2024], ticks: [1996, 2000, 2005, 2010, 2015, 2020, 2024] });
  const y = linearScale({ domain: WGI_RANGE, axis: "y", ticks: [-2.5, -1.25, 0, 1.25, 2.5] });
  const drawn = lines.map((country) => ({
    ...country,
    color: colors.colorOf(country.slug),
    path: linePath(country.years, { x: (row) => row.year, y: (row) => row.value, xScale: x, yScale: y, maxStep: 1 }),
  }));
  const marks: ChartMark[] = years.map((year) => ({
    id: String(year),
    title: String(year),
    rows: drawn.map(({ name, color, years: rows }) => ({
      label: name,
      color,
      value: two(rows.find((row) => row.year === year)?.value ?? NaN),
    })),
  }));
  return (
    <div className="chart-gallery__wide">
      <ChartFigure
        title="Uruguay has scored above Chile on rule of law since 2020"
        description="World Bank estimate on its own scale, from −2.5 to 2.5. Higher means stronger rule of law."
        source={WgiSource}
        notes={<p>The publisher released no estimates for 1997, 1999 or 2001, so those years are left open.</p>}
        table={yearTable(lines)}
        marks={marks}
      >
        <Plot
          height={300}
          x={{ scale: x }}
          y={{ scale: y, title: "Estimate, −2.5 to 2.5" }}
          endLabels={drawn.map(({ slug, name, color, path }) => ({ key: slug, label: name, color, y: path.points[path.points.length - 1].y }))}
        >
          {years.map((year) => <PlotAnchor key={year} x={x(year)} mark={String(year)} />)}
          {drawn.map(({ slug, color, path }) => (
            <g key={slug}>
              <PlotLine d={path.d} color={color} />
              {path.points.filter((point) => point.alone).map((point) => (
                <PlotDot key={point.x} x={point.x} y={point.y} r={4} color={color} />
              ))}
            </g>
          ))}
        </Plot>
      </ChartFigure>
    </div>
  );
}

function PanelSpecimen() {
  const x = timeScale({ domain: [1996, 2024], ticks: [2000, 2020] });
  const y = linearScale({ domain: WGI_RANGE, axis: "y", ticks: [-2.5, 0, 2.5] });
  const panels = ["bolivia", "ecuador", "guyana", "paraguay"].map((slug) => ruleOfLaw.find((country) => country.slug === slug)).filter((country) => country !== undefined);
  return (
    <ChartFigure
      title="Bolivia lost the most ground of these four countries"
      description="Rule of law, one panel per country on the same axes."
      source={WgiSource}
      table={yearTable(panels)}
      marks={years.map((year) => ({
        id: String(year),
        title: String(year),
        rows: panels.map((country) => ({ label: country.name, value: two(country.years.find((row) => row.year === year)?.value ?? NaN) })),
      }))}
    >
      <div className="chart-gallery__panels">
        {panels.map((country) => {
          const path = linePath(country.years, { x: (row) => row.year, y: (row) => row.value, xScale: x, yScale: y, maxStep: 1 });
          return (
            <Plot key={country.slug} height={110} title={country.name} x={{ scale: x }} y={{ scale: y }}>
              {years.map((year) => <PlotAnchor key={year} x={x(year)} mark={String(year)} />)}
              <PlotLine d={path.d} />
              {path.points.filter((point) => point.alone).map((point) => <PlotDot key={point.x} x={point.x} y={point.y} r={3} />)}
            </Plot>
          );
        })}
      </div>
    </ChartFigure>
  );
}

const TYPES = ["legislative", "presidential"] as const;
const TYPE_LABEL = { legislative: "Legislative", presidential: "Presidential" } as const;

function CalendarSpecimen() {
  const x = timeScale({ domain: ["2026-08", "2027-05"] });
  const colorsByType = assignColors(TYPES);
  const end = chartDateInterval("2027-05").start;
  const dated = DATA.elections.filter(({ date }) => {
    const interval = chartDateInterval(date);
    return interval.precision === "day" && interval.start < end;
  });
  const yearOnly = DATA.elections.filter(({ date }) => chartDateInterval(date).precision === "year");
  const idOf = ({ country, type }: { country: string; type: string }) => `${country} ${type}`;
  const { wide, narrow } = responsiveSwarm(dated.map((election) => ({ key: idOf(election), at: x(election.date), r: 6 })));
  return (
    <ChartFigure
      title="Ten votes between August 2026 and April 2027 have a known day"
      description="Each dot is one election with an exact date on record."
      source={<>Source: <Link href="/elections">Civica Atlas election calendar</Link>, excerpt captured {CAPTURED}.</>}
      notes={<p>Not drawn, because only the year 2026 is recorded: {yearOnly.map(({ country }) => country).join(", ")}.</p>}
      legend={<Legend items={TYPES.map((type) => ({ label: TYPE_LABEL[type], color: colorsByType.colorOf(type), shape: "dot" }))} />}
      table={{
        columns: [{ label: "Country" }, { label: "Election" }, { label: "Date" }],
        rows: [...dated, ...yearOnly].map(({ country, type, date }) => ({
          id: `${country} ${type} ${date}`,
          cells: [country, TYPE_LABEL[type as keyof typeof TYPE_LABEL], formatChartDate(date)],
        })),
      }}
      marks={dated.map(({ country, type, date }) => ({
        id: idOf({ country, type }),
        title: country,
        rows: [{ label: TYPE_LABEL[type as keyof typeof TYPE_LABEL], value: formatChartDate(date) }],
      }))}
    >
      <Plot height={wide.height + 24} heightNarrow={narrow.height + 24} x={{ scale: x, grid: true }}>
        {dated.map((election) => (
          <PlotDot
            key={idOf(election)}
            x={x(election.date)}
            y={wide.y.get(idOf(election))}
            yNarrow={narrow.y.get(idOf(election))}
            r={6}
            color={colorsByType.colorOf(election.type)}
            mark={idOf(election)}
          />
        ))}
      </Plot>
    </ChartFigure>
  );
}

export function TimeSpecimens() {
  return (
    <>
      <LineSpecimen />
      <PanelSpecimen />
      <CalendarSpecimen />
    </>
  );
}
