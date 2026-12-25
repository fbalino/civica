import Link from "next/link";

import {
  AreaCompare,
  BarCell,
  BarList,
  Beeswarm,
  IntervalRows,
  MeasureRows,
  PartyScatter,
  ScreeChart,
  StripDistribution,
  WeightsBar,
  type Measure,
  type PartyPosition,
} from "@/components/charts/distribution";
import { DataTable } from "@/components/editorial/DataTable";
import pca from "@/lib/ci/pca-analysis.generated.json";
import { civicaIndex } from "@/lib/content/site-state";
import domainCoverage from "@/lib/provenance/domain-coverage.generated.json";
import { DATA, FactbookSource, ruleOfLaw, STATES, WGI_RANGE, WgiSource } from "./data";

const [WGI_LOW, WGI_HIGH] = WGI_RANGE;
const INVENTED = "Invented values, to show the form. They describe no real country, publisher or party.";

const lifeExpectancy = DATA.lifeExpectancy.map(([key, name, , value]) => ({ key: String(key), name: String(name), value: Number(value) }));
const southAmerica = { count: DATA.southAmerica.length, name: "South American states" };
const among = (measure: "gdpPerPerson" | "area" | "literacy") =>
  DATA.southAmerica.map((row) => ({ key: row.slug, name: row.name, value: row[measure] }));

function RuleOfLaw() {
  return (
    <IntervalRows
      title="Rule of law: only Uruguay and Chile lie wholly above zero"
      description="World Bank estimates for 2024 with their published 90% intervals. Where two intervals overlap, the order of the countries is uncertain."
      source={WgiSource}
      measure="Estimate, −2.5 to 2.5"
      intervalName="90% interval"
      scale={{ low: WGI_LOW, high: WGI_HIGH, ticks: [-2.5, -1.25, 0, 1.25, 2.5], format: { digits: 2 } }}
      selected="uruguay"
      rows={[...ruleOfLaw]
        .sort((a, b) => b.y2024.value - a.y2024.value)
        .map(({ slug, name, y2024: { value, low, high } }) => ({ id: slug, label: name, href: `/country/${slug}`, value, interval: { low, high } }))}
    />
  );
}

const country = (id: string, label: string) => ({ id, label });
const [ALDER, BIRCH, CEDAR] = [country("alder", "Alder"), country("birch", "Birch"), country("cedar", "Cedar")];

const MEASURES: Measure[] = [
  {
    id: "democracy",
    label: "Democracy index",
    publisher: "Example Institute, 2024",
    scale: { low: 0, high: 1, ticks: [0, 0.25, 0.5, 0.75, 1], lowMeans: "less democratic", highMeans: "more democratic", format: { digits: 2 } },
    estimates: [
      { ...ALDER, value: 0.79, interval: { low: 0.75, high: 0.84 } },
      { ...BIRCH, value: 0.52, interval: { low: 0.45, high: 0.59 } },
      { ...CEDAR, value: 0.81, interval: { low: 0.76, high: 0.86 } },
    ],
  },
  {
    id: "law",
    label: "Rule of law",
    publisher: "Example Bank, 2024",
    scale: { low: -2.5, high: 2.5, ticks: [-2.5, 0, 2.5], lowMeans: "weaker", highMeans: "stronger", format: { digits: 2 } },
    estimates: [
      { ...ALDER, value: 1.63, interval: { low: 1.37, high: 1.89 } },
      { ...BIRCH, value: -0.21, interval: { low: -0.47, high: 0.05 } },
      { ...CEDAR, value: 1.2, interval: { low: 0.94, high: 1.46 } },
    ],
  },
  {
    id: "rights",
    label: "Rights and liberties",
    publisher: "Example House, 2025",
    scale: { low: 2, high: 14, ticks: [2, 6, 10, 14], lowMeans: "freer", highMeans: "less free" },
    estimates: [
      { ...ALDER, value: 2 },
      { ...BIRCH, value: 8 },
      { ...CEDAR, value: 3 },
    ],
  },
  {
    id: "corruption",
    label: "Perceived corruption",
    publisher: "Example Watch, 2024",
    scale: { low: 0, high: 100, ticks: [0, 50, 100], lowMeans: "more corrupt", highMeans: "cleaner" },
    estimates: [
      { ...ALDER, value: null, absence: "the publisher did not cover it in 2024" },
      { ...BIRCH, value: 41, interval: { low: 38.2, high: 43.8 } },
      { ...CEDAR, value: 76, interval: { low: 73.6, high: 78.4 } },
    ],
  },
];

function OneCountryManyPublishers() {
  return (
    <MeasureRows
      title="Example: one country on four publishers’ own scales"
      description="Each strip runs over that publisher’s full range. Rights and liberties runs from freer to less free, as published."
      source={INVENTED}
      intervalName="Publisher’s interval"
      measures={MEASURES.map((measure) => ({ ...measure, estimates: measure.estimates.slice(0, 1) }))}
    />
  );
}

function FewCountriesManyPublishers() {
  return (
    <MeasureRows
      title="Example: three countries on four publishers’ own scales"
      description="Countries are compared inside one publisher’s scale at a time. The scales are never lined up with each other."
      source={INVENTED}
      intervalName="Publisher’s interval"
      measures={MEASURES}
    />
  );
}

function LifeExpectancySwarm() {
  return (
    <Beeswarm
      title="Uruguayans live longer than people in most countries"
      description="Life expectancy at birth. Each dot is one sovereign state."
      source={FactbookSource}
      measure="Life expectancy at birth, years"
      format={{ digits: 1 }}
      ticks={[50, 60, 70, 80, 90]}
      domain={[50, 90]}
      values={lifeExpectancy}
      selected="uruguay"
      population={STATES}
    />
  );
}

function UruguayAmongNeighbours() {
  return (
    <StripDistribution
      title="Uruguay is small, literate and among the richest on its continent"
      description="Each tick is one state. A percentage runs from 0 to 100, the other measures from the lowest value to the highest. Both extremes are named."
      source={FactbookSource}
      selected={{ key: "uruguay", name: "Uruguay" }}
      population={southAmerica}
      strips={[
        { id: "gdp", label: "GDP per person, US dollars (PPP)", values: among("gdpPerPerson") },
        { id: "literacy", label: "Adults who can read, %", format: { digits: 1, unit: "%" }, values: among("literacy") },
        { id: "area", label: "Total area, km²", values: among("area") },
      ]}
    />
  );
}

function UruguayAmongAll() {
  return (
    <StripDistribution
      title="The same measure as one line"
      description="Life expectancy again, in one line. For pages that show several measures in a row."
      source={FactbookSource}
      selected={{ key: "uruguay", name: "Uruguay" }}
      population={STATES}
      strips={[{ id: "life", label: "Life expectancy at birth, years", format: { digits: 1 }, values: lifeExpectancy }]}
    />
  );
}

function GdpBars() {
  return (
    <BarList
      title="Guyana has by far the highest GDP per person in South America"
      description="Purchasing power parity, US dollars."
      source={FactbookSource}
      measure="US dollars"
      rowName="Country"
      limit={8}
      selected="uruguay"
      rows={[...DATA.southAmerica]
        .sort((a, b) => b.gdpPerPerson - a.gdpPerPerson)
        .map(({ slug, name, gdpPerPerson }) => ({ id: slug, label: name, href: `/country/${slug}`, value: gdpPerPerson }))}
    />
  );
}

const COVERAGE = ["bills", "parties", "organizations", "constitutions", "elections"];

function CoverageBars() {
  return (
    <BarList
      title="Bills are on record for few countries"
      description="Sovereign states with at least one record, by kind of record."
      source={<>Source: <Link href="/methodology/source-coverage">Civica Atlas source coverage report</Link>.</>}
      measure="States on record"
      rowName="Record"
      outOf={domainCoverage.scope.eligibleJurisdictions}
      rows={domainCoverage.domains
        .filter(({ id }) => COVERAGE.includes(id))
        .sort((a, b) => a.jurisdictionsCovered - b.jurisdictionsCovered)
        .map(({ id, label, jurisdictionsCovered }) => ({ id, label, value: jurisdictionsCovered }))}
    />
  );
}

function BarsInATable() {
  const rows = [...DATA.southAmerica].sort((a, b) => b.area - a.area).slice(0, 5);
  const largest = rows[0].area;
  return (
    <div>
      <DataTable aria-label="Bars inside a table">
        <thead>
          <tr><th scope="col">Country</th><th scope="col" data-numeric="">Total area, km²</th><th scope="col" data-numeric="">Adults who can read</th></tr>
        </thead>
        <tbody>
          {rows.map(({ slug, name, area, literacy }) => (
            <tr key={slug}>
              <th scope="row"><Link href={`/country/${slug}`}>{name}</Link></th>
              <td data-numeric=""><BarCell value={area} max={largest}>{area.toLocaleString("en-US")}</BarCell></td>
              <td data-numeric=""><BarCell value={literacy} max={100} open>{literacy.toFixed(1)}%</BarCell></td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

function IndexWeights() {
  return (
    <WeightsBar
      title="No part of the beta Index weighs much more than another"
      description="Weights of the four dimensions of the Civica Index, a research beta."
      source={<>Civica’s own weights, set out in the <Link href="/civica-index/methodology">Index methodology</Link>.</>}
      weights={civicaIndex.dimensions.map(({ id, label, weight }) => ({ id, label, weight: Math.round(weight * 100) }))}
    />
  );
}

function Scree() {
  return (
    <ScreeChart
      title="One component carries nearly all of the variance"
      description={`Principal components of the four Index inputs, for ${pca.panelSize} countries in ${pca.panelYear}.`}
      source={<>Civica’s own analysis, described in the <Link href="/civica-index/methodology/pca-appendix">appendix</Link>.</>}
      components={pca.eigenvalues.map(({ component, eigenvalue, varianceExplained }) => ({ id: component, eigenvalue, share: varianceExplained }))}
    />
  );
}

function Areas() {
  return (
    <AreaCompare
      title="Brazil is 48 times the size of Uruguay"
      description="Total area in km², land and inland water. Every square is drawn to the same scale."
      source={FactbookSource}
      selected="uruguay"
      rows={[...DATA.southAmerica].sort((a, b) => a.area - b.area).map(({ slug, name, area }) => ({ id: slug, label: name, href: `/country/${slug}`, area }))}
    />
  );
}

/* Invented parties. V-Party values stay out until their reuse terms are settled. */
const NAMED: [country: string, name: string, x: number, y: number, codedYear: number][] = [
  ["Alder", "Workers’ Front", -1.9, 0.07, 2019],
  ["Alder", "Civic Alliance", 0.9, 0.03, 2019],
  ["Alder", "National Union", 1.4, 0.06, 2019],
  ["Alder", "Homeland", 2.7, 0.78, 2017],
  ["Alder", "Old Radical Party", -0.4, 0.31, 1994],
  ["Birch", "People’s Congress", -0.6, 0.93, 2018],
  ["Birch", "Reform Movement", 0.5, 0.41, 2018],
  ["Birch", "Farmers’ League", 1.8, 0.55, 2013],
  ["Cedar", "Social Democrats", -1.2, 0.02, 2017],
  ["Cedar", "Green List", -1.7, 0.02, 2017],
  ["Cedar", "Liberal Forum", 1.6, 0.04, 2017],
  ["Cedar", "Christian Union", 1.1, 0.12, 2017],
  ["Cedar", "New Path (north)", 0.2, 0.6, 2015],
  ["Cedar", "New Path (south)", 0.2, 0.6, 2015],
];

const wave = (i: number, step: number) => (Math.sin(i * step) + Math.sin(i * step * 2.7)) / 2;

const PARTIES: PartyPosition[] = [
  ...NAMED.map(([name, party, x, y, codedYear]) => ({
    id: `${name} ${party}`,
    name: party,
    country: { key: name.toLowerCase(), name },
    position: { x, y, codedYear },
  })),
  { id: "Cedar Independents", name: "Independents", country: { key: "cedar", name: "Cedar" }, position: null },
  ...Array.from({ length: 160 }, (_, i) => {
    const group = `Country ${String.fromCharCode(68 + (i % 20))}`;
    return {
      id: `other ${i}`,
      name: `Party ${i + 1}`,
      country: { key: group.toLowerCase(), name: group },
      position: { x: Number((wave(i, 1.31) * 3.4).toFixed(2)), y: Number((Math.abs(wave(i + 7, 2.17)) ** 1.5).toFixed(2)), codedYear: 2011 + (i % 9) },
    };
  }),
];

function Parties() {
  return (
    <PartyScatter
      title="Example: one country’s parties among all the others"
      description="Two expert-coded measures. Each name carries the year its position was coded for."
      source={INVENTED}
      parties={PARTIES}
      initialCountry="alder"
      x={{ title: "Economic position, −4 left to 4 right", label: "Economic position", domain: [-4, 4], ticks: [-4, -2, 0, 2, 4], format: { digits: 2, signed: true } }}
      y={{ title: "Anti-pluralism, 0 to 1", label: "Anti-pluralism", domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], format: { digits: 2 } }}
    />
  );
}

export function DistributionSection() {
  return (
    <>
      <RuleOfLaw />
      <OneCountryManyPublishers />
      <div className="chart-gallery__wide"><FewCountriesManyPublishers /></div>
      <div className="chart-gallery__wide"><LifeExpectancySwarm /></div>
      <UruguayAmongNeighbours />
      <UruguayAmongAll />
      <div className="chart-gallery__wide"><Parties /></div>
      <div className="chart-gallery__wide"><Areas /></div>
      <GdpBars />
      <CoverageBars />
      <IndexWeights />
      <BarsInATable />
      <div className="chart-gallery__wide"><Scree /></div>
    </>
  );
}
