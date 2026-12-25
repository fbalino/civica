import Link from "next/link";

import { ChartFigure, Legend, PlotBar, PlotDot, RowPlot } from "@/components/charts";
import { CHART_CONTEXT, CHART_INTERVAL, CHART_NEUTRAL, CHART_SELECTED, formatChartValue, linearScale } from "@/lib/charts";
import { DATA, FactbookSource, ruleOfLaw, WgiSource, WGI_RANGE } from "./data";

const two = (value: number) => formatChartValue(value, { digits: 2, signed: true });

function IntervalSpecimen() {
  const x = linearScale({ domain: WGI_RANGE, ticks: [-2.5, -1.25, 0, 1.25, 2.5] });
  const rows = [...ruleOfLaw].sort((a, b) => b.y2024.value - a.y2024.value);
  return (
    <ChartFigure
      title="Uruguay and Chile overlap, so neither clearly leads"
      description="Rule of law in 2024. The dot is the World Bank’s estimate and the band its published 90% interval. Where two bands overlap, the estimates do not clearly separate the countries."
      source={WgiSource}
      legend={<Legend items={[{ label: "Estimate", color: CHART_NEUTRAL, shape: "dot" }, { label: "90% interval", color: CHART_INTERVAL, shape: "interval" }]} />}
      table={{
        columns: [{ label: "Country" }, { label: "Estimate", numeric: true }, { label: "Low", numeric: true }, { label: "High", numeric: true }],
        rows: rows.map(({ slug, name, y2024 }) => ({
          id: slug,
          cells: [<Link key={slug} href={`/country/${slug}`}>{name}</Link>, two(y2024.value), two(y2024.low), two(y2024.high)],
        })),
      }}
      marks={rows.map(({ slug, name, y2024 }) => ({
        id: slug,
        title: name,
        rows: [
          { label: "Estimate", value: two(y2024.value) },
          { label: "90% interval", value: `${two(y2024.low)} to ${two(y2024.high)}` },
        ],
      }))}
    >
      <RowPlot
        x={{ scale: x, title: "Estimate, −2.5 to 2.5" }}
        rows={rows.map(({ slug, name, y2024 }) => ({
          id: slug,
          label: name,
          value: two(y2024.value),
          selected: slug === "uruguay",
          marks: (
            <>
              <PlotBar x0={x(y2024.low)} x1={x(y2024.high)} thickness={10} color={CHART_INTERVAL} />
              <PlotDot x={x(y2024.value)} color={slug === "uruguay" ? CHART_SELECTED : CHART_NEUTRAL} />
            </>
          ),
        }))}
      />
    </ChartFigure>
  );
}

function ChangeSpecimen() {
  const x = linearScale({ domain: WGI_RANGE, ticks: [-2.5, -1.25, 0, 1.25, 2.5] });
  const rows = ruleOfLaw
    .map(({ slug, name, years }) => {
      const from = years.find(({ year }) => year === 2004)?.value ?? NaN;
      const to = years.find(({ year }) => year === 2024)?.value ?? NaN;
      return { slug, name, from, to };
    })
    .sort((a, b) => b.to - b.from - (a.to - a.from));
  return (
    <ChartFigure
      title="Venezuela fell furthest in twenty years"
      description="Rule of law in 2004 and 2024, sorted by change. Civica subtracted the publisher’s two estimates."
      source={WgiSource}
      legend={<Legend items={[{ label: "2004", color: CHART_NEUTRAL, shape: "ring" }, { label: "2024", color: CHART_NEUTRAL, shape: "dot" }]} />}
      table={{
        columns: [{ label: "Country" }, { label: "2004", numeric: true }, { label: "2024", numeric: true }, { label: "Change", numeric: true }],
        rows: rows.map(({ slug, name, from, to }) => ({ id: slug, cells: [name, two(from), two(to), two(to - from)] })),
      }}
      marks={rows.map(({ slug, name, from, to }) => ({
        id: slug,
        title: name,
        rows: [{ label: "2004", value: two(from) }, { label: "2024", value: two(to) }],
      }))}
    >
      <RowPlot
        x={{ scale: x, title: "Estimate, −2.5 to 2.5" }}
        valueTitle="Change"
        rows={rows.map(({ slug, name, from, to }) => ({
          id: slug,
          label: name,
          value: two(to - from),
          marks: (
            <>
              <PlotBar x0={x(from)} x1={x(to)} thickness={4} color={CHART_CONTEXT} />
              <PlotDot x={x(from)} hollow />
              <PlotDot x={x(to)} />
            </>
          ),
        }))}
      />
    </ChartFigure>
  );
}

function OwnScaleSpecimen() {
  const uruguay = ruleOfLaw.find(({ slug }) => slug === "uruguay");
  const facts = DATA.southAmerica.find(({ slug }) => slug === "uruguay");
  if (!uruguay || !facts) return null;
  const law = linearScale({ domain: WGI_RANGE });
  const literacy = linearScale({ domain: [0, 100] });
  const percent = formatChartValue(facts.literacy, { digits: 1, unit: "%" });
  return (
    <ChartFigure
      title="Each measure keeps its publisher’s scale"
      description="Uruguay on two scales that cannot be compared with each other. The numbers under a strip are the ends of the publisher’s range."
      source="Sources: World Bank, Worldwide Governance Indicators 2024 (CC BY 4.0); CIA World Factbook, January 2026 archive (public domain)."
      table={{
        columns: [{ label: "Measure" }, { label: "Value", numeric: true }, { label: "Range" }],
        rows: [
          { id: "law", cells: ["Rule of Law", two(uruguay.y2024.value), "−2.5 to 2.5"] },
          { id: "literacy", cells: ["Literacy rate", percent, "0% to 100%"] },
        ],
      }}
    >
      <RowPlot
        rows={[
          {
            id: "law",
            label: "Rule of Law",
            value: two(uruguay.y2024.value),
            ends: { low: "−2.5, weaker", high: "2.5, stronger" },
            marks: (
              <>
                <PlotBar x0={law(uruguay.y2024.low)} x1={law(uruguay.y2024.high)} thickness={10} color={CHART_INTERVAL} />
                <PlotDot x={law(uruguay.y2024.value)} />
              </>
            ),
          },
          {
            id: "literacy",
            label: "Literacy rate",
            value: percent,
            ends: { low: "0%", high: "100%" },
            marks: <PlotDot x={literacy(facts.literacy)} />,
          },
        ]}
      />
    </ChartFigure>
  );
}

function BarSpecimen() {
  const rows = [...DATA.southAmerica].sort((a, b) => b.gdpPerPerson - a.gdpPerPerson);
  const x = linearScale({ domain: [0, rows[0].gdpPerPerson], nice: true, ticks: 4 });
  const money = (value: number) => `$${formatChartValue(value)}`;
  return (
    <ChartFigure
      title="Guyana has by far the highest GDP per person in South America"
      description="GDP per person at purchasing power parity, US dollars."
      source={FactbookSource}
      table={{
        columns: [{ label: "Country" }, { label: "GDP per person (PPP)", numeric: true }],
        rows: rows.map(({ slug, name, gdpPerPerson }) => ({ id: slug, cells: [name, money(gdpPerPerson)] })),
      }}
    >
      <RowPlot
        x={{ scale: x, title: "US dollars" }}
        rows={rows.map(({ slug, name, gdpPerPerson }) => ({
          id: slug,
          label: name,
          value: money(gdpPerPerson),
          marks: <PlotBar x0={x(0)} x1={x(gdpPerPerson)} thickness={14} color={slug === "guyana" ? CHART_SELECTED : CHART_NEUTRAL} />,
        }))}
      />
    </ChartFigure>
  );
}

export function ComparisonSpecimens() {
  return (
    <>
      <IntervalSpecimen />
      <ChangeSpecimen />
      <BarSpecimen />
      <OwnScaleSpecimen />
    </>
  );
}
