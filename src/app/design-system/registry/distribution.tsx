import Link from "next/link";

import {
  AreaCompare,
  BarList,
  Beeswarm,
  DividedBar,
  IntervalCurve,
  MeasureRows,
  PartyScatter,
  ScreeChart,
  StripDistribution,
  WeightsBar,
  type Measure,
  type PartyPosition,
} from "@/components/charts/distribution";
import { CHART_AMOUNT, CHART_AMOUNT_SOFT, CHART_AMOUNT_STRONG, CHART_CATEGORICAL } from "@/lib/charts";
import directory from "@/lib/jurisdictions/directory.generated.json";
import pca from "@/lib/ci/pca-analysis.generated.json";
import { civicaIndex } from "@/lib/content/site-state";
import domainCoverage from "@/lib/provenance/domain-coverage.generated.json";
import { DATA, FactbookSource, STATES } from "./chart-data";
import type { RegistryGroup } from "./types";

const jurisdictionOf = (slug: string) => directory.rows.find((row) => row.slug === slug)?.iso3 ?? undefined;
const INVENTED = "Invented values, to show the form. They describe no real country, publisher or party.";

const lifeExpectancy = DATA.lifeExpectancy.map(([key, name, , value]) => ({ key: String(key), name: String(name), value: Number(value) }));
const southAmerica = { count: DATA.southAmerica.length, name: "South American states" };
const among = (measure: "gdpPerPerson" | "area" | "literacy") =>
  DATA.southAmerica.map((row) => ({ key: row.slug, name: row.name, value: row[measure] }));

/** An invented world, so that the slope is nobody's record. */
const WORLD = Array.from({ length: 60 }, (_, i) => {
  const value = Number((0.5 + 0.44 * Math.sin((i / 59 - 0.5) * Math.PI)).toFixed(3));
  const reach = 0.03 + 0.035 * Math.abs(Math.sin(i * 1.7));
  return { key: `c${i}`, name: `Country ${i + 1}`, value, interval: { low: Math.max(0, Number((value - reach).toFixed(3))), high: Math.min(1, Number((value + reach).toFixed(3))) } };
});
const curve = {
  source: INVENTED,
  measure: "Example index",
  publisher: "V-Dem",
  intervalName: "Publisher’s interval",
  scale: { low: 0, high: 1, ticks: [0, 0.5, 1], format: { digits: 2 } },
  values: WORLD,
  population: { count: 64, name: "example states" },
};
/** For the examples whose other countries are only context. */
const elsewhere = { readable: "selected", table: { href: "#IntervalCurve", label: "Where the whole table is" } } as const;

function CurveOfOne() {
  return <IntervalCurve {...curve} {...elsewhere} title="Example: one country and the others its interval touches" description="Each line is a country, in the order of its estimate. The band carries the chosen country’s interval across." selected="c38" />;
}

function CurveOfAll() {
  return <IntervalCurve {...curve} title="Example: a whole world on one publisher’s scale" description="Each line is a country, in the order of its estimate." />;
}

function CurveWithoutIntervals() {
  return <IntervalCurve {...curve} {...elsewhere} publisher="Freedom House" intervalName={undefined} title="Example: a publisher that gives no interval" description="Equal ratings make steps." values={WORLD.map(({ key, name, value }) => ({ key, name, value: Math.round(value * 10) / 10 }))} />;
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
    scale: { low: 2, high: 14, fromHigh: true, ticks: [14, 10, 6, 2], lowMeans: "freer", highMeans: "less free" },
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
      description="Each strip runs over that publisher’s full range. Rights and liberties gives its low number to the freest, so it is drawn from 14 to 2, with the publisher’s own numbers."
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

function Everyone() {
  return (
    <Beeswarm
      title="Most laws of the kind are from after 1990"
      description={`Year the law was passed. Each dot is one state. ${INVENTED}`}
      source="No publisher."
      measure="Year passed"
      format={{ year: true }}
      domain={[1900, 2030]}
      values={[1912, 1931, 1949, 1958, 1976, 1988, 1991, 1992, 1993, 1995, 1996, 2004, 2008, 2010, 2016].map((value, i) => ({ key: `s${i}`, name: `State ${i + 1}`, value }))}
      population={{ count: 15, name: "states" }}
    />
  );
}

function AreaSwarm() {
  return <Beeswarm title="South American states run from 160,000 to 8.5 million km²" description="Total area in km²." source={FactbookSource} measure="Total area, km²" powers values={among("area")} population={southAmerica} />;
}

function CutSwarm() {
  return (
    <Beeswarm
      title="Example: median inflation is 3.1%"
      description="Invented yearly changes in prices around zero, using the diverging ramp."
      source={INVENTED}
      measure="Change in a year, %"
      format={{ digits: 1, unit: "%" }}
      ramp="diverging"
      center={0}
      drawTo={20}
      values={[
        { key: "neg1", name: "Country 1", value: -4.2 },
        { key: "neg2", name: "Country 2", value: -1.1 },
        ...WORLD.slice(0, 30).map(({ key, name, value }) => ({ key, name, value: Number((value * 14 - 0.5).toFixed(1)) })),
        { key: "far", name: "Country 120", value: 219.9 },
      ]}
      population={{ count: 36, name: "example states" }}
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

/** Invented, so that no real place stands for a hyperinflation. */
const PRICES = WORLD.map(({ key, name, value }, i) => ({ key, name, value: i === 59 ? 219.9 : i === 58 ? 91.4 : Number((value * 22 - 4).toFixed(1)) }));

function ACountryAmongAll() {
  return (
    <StripDistribution
      title="Example: a range around the figure, and two values past the end of the line"
      description="The band is the publisher’s range for the chosen country. Prices are drawn to 40%, and what is above stands at the end and is named."
      source={INVENTED}
      selected={{ key: "c38", name: "Country 39" }}
      population={{ count: 64, name: "example states" }}
      strips={[
        { id: "index", label: "Example index, 0 to 1", domain: [0, 1], format: { digits: 2 }, values: WORLD.map(({ key, name, value }) => ({ key, name, value })), interval: WORLD[38].interval },
        { id: "prices", label: "Rise in prices, % in a year", format: { digits: 1, unit: "%" }, drawTo: 40, values: PRICES, when: "2022" },
      ]}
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
      description="Total area in km², land and inland water. Every outline is drawn to the same scale, from an equal-area map."
      source={FactbookSource}
      selected="uruguay"
      rows={[...DATA.southAmerica].sort((a, b) => a.area - b.area).map(({ slug, name, area }) => ({ id: slug, label: name, href: `/country/${slug}`, area, iso3: jurisdictionOf(slug) }))}
    />
  );
}

function AreaColumns() {
  return (
    <AreaCompare
      columns
      title="Bolivia is 6.2 times the size of Uruguay"
      description="Total area in km². Each place stands over its own column of a table."
      source={FactbookSource}
      rows={DATA.southAmerica.filter(({ slug }) => ["uruguay", "bolivia"].includes(slug)).map(({ slug, name, area }, i) => ({ id: slug, label: name, area, iso3: jurisdictionOf(slug), color: CHART_CATEGORICAL[i] }))}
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
  ...NAMED.map(([name, party, x, y, codedYear], i) => ({
    id: `${name} ${party}`,
    name: party,
    country: { key: name.toLowerCase(), name },
    position: { x, y, codedYear },
    share: [41, 33, 14, 9, 3, 48, 27, 12, 30, 11, 26, 21, 7, 4][i],
  })),
  { id: "Cedar Independents", name: "Independents", country: { key: "cedar", name: "Cedar" }, position: null },
  { id: "Dogwood Union", name: "Union", country: { key: "dogwood", name: "Dogwood" }, position: null },
  ...Array.from({ length: 80 }, (_, i) => {
    const group = `Country ${String.fromCharCode(68 + (i % 20))}`;
    return {
      id: `other ${i}`,
      name: `Party ${i + 1}`,
      share: Math.round(4 + 38 * Math.abs(wave(i, 1.9))),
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
      findingOf={(country, parties) => `${country}: ${parties.length} parties have a position that can be drawn.`}
      x={{ title: "Economic position, −4 left to 4 right", label: "Economic position", domain: [-4, 4], ticks: [-4, -2, 0, 2, 4], format: { digits: 2, signed: true } }}
      y={{ title: "Anti-pluralism, 0 to 1", label: "Anti-pluralism", domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], format: { digits: 2 } }}
    />
  );
}

export const distribution: RegistryGroup = {
  id: "distribution",
  title: "Countries, values, and shares",
  intro: "One value for each country, or the parts of a whole. Each publisher keeps its own scale, and the country the page is about stands out.",
  entries: [
    {
      name: "MeasureRows",
      file: "src/components/charts/distribution/MeasureRows.tsx",
      purpose: "Several publishers' measures, each on its own scale.",
      rule: "Countries are compared inside one publisher's scale, and the scales are never lined up with each other. Say what each end means, as the publisher does. Where a publisher gives its low number to the most of what is measured, fromHigh in its scale draws it from the high number, so that right is more on every line.",
      examples: [
        { state: "One country", show: <OneCountryManyPublishers /> },
        { state: "Three countries, one without a value", wide: true, show: <FewCountriesManyPublishers /> },
      ],
    },
    {
      name: "IntervalCurve",
      file: "src/components/charts/distribution/IntervalCurve.tsx",
      purpose: "Every country in the order of one publisher's estimate, each with the publisher's interval.",
      rule: "One figure for each publisher, over its full scale. With selected, that country's interval runs on as a band, so a reader sees which others it cannot be told apart from. For a few countries, use MeasureRows.",
      examples: [
        { state: "One country picked out", wide: true, show: <CurveOfOne /> },
        { state: "Nobody picked out: the two ends are named", show: <CurveOfAll /> },
        { state: "A publisher without intervals", show: <CurveWithoutIntervals /> },
      ],
    },
    {
      name: "Beeswarm",
      file: "src/components/charts/distribution/Beeswarm.tsx",
      purpose: "Every country as a dot on one measure, with one of them named.",
      rule: "To show where a country stands among all others. Say how many there are and how many have no value.",
      examples: [
        { state: "One country among all sovereign states", wide: true, show: <LifeExpectancySwarm /> },
        { state: "All of them, and none in particular", wide: true, show: <Everyone /> },
        { state: "powers, for amounts of every size, with nobody picked out", show: <AreaSwarm /> },
        { state: "drawTo: one value would flatten the rest", show: <CutSwarm /> },
      ],
    },
    {
      name: "StripDistribution",
      file: "src/components/charts/distribution/StripDistribution.tsx",
      purpose: "Where one country stands on several measures, one line for each.",
      rule: "Flatter than a Beeswarm, for several measures in a column. Both extremes are named. Give the publisher's range where it has one, and drawTo where one value would flatten the rest: every value past it is named under the figure.",
      examples: [
        { state: "Three measures", show: <UruguayAmongNeighbours /> },
        { state: "interval, drawTo and when", show: <ACountryAmongAll /> },
      ],
    },
    {
      name: "PartyScatter",
      file: "src/components/charts/distribution/PartyScatter.tsx",
      purpose: "Parties on two coded measures, one country's named among all the others.",
      rule: "Every position carries the year it was coded for. None coded before 2010 or shared between parties is drawn, and the figure says how many were left out. The title holds for every country; findingOf speaks for the one on show.",
      examples: [{ state: "With a country to choose", wide: true, show: <Parties /> }],
    },
    {
      name: "BarList",
      file: "src/components/charts/distribution/BarList.tsx",
      purpose: "Amounts from zero, longest first.",
      rule: "For amounts that can be added: money, people, seats, counts. Never for a score that has no zero. With outOf the track is the whole. In a row of the almanac, use AmountBars.",
      examples: [
        { state: "limit and selected", show: <GdpBars /> },
        { state: "outOf", show: <CoverageBars /> },
      ],
    },
    {
      name: "WeightsBar",
      file: "src/components/charts/distribution/WeightsBar.tsx",
      purpose: "The weights of a method, as parts of one hundred.",
      rule: "On methodology pages, for a method Civica set itself.",
      examples: [{ state: "Four weights", show: <IndexWeights /> }],
    },
    {
      name: "DividedBar",
      file: "src/components/charts/distribution/DividedBar.tsx",
      purpose: "One count, divided into all of its parts.",
      rule: "Where the parts add up to the whole and the reader should see that they do. It stops the build when they do not. For counts that overlap, use BarList.",
      examples: [
        {
          state: "Three parts",
          wide: true,
          show: (
            <DividedBar
              title="Most invented facts rest on one source"
              description="Every fact, by what stands behind it."
              source="Invented numbers, for this page only."
              measure="Facts"
              rowName="What stands behind the fact"
              whole={100}
              parts={[
                { id: "one", label: "One source", value: 74, color: CHART_AMOUNT_SOFT },
                { id: "several", label: "Several sources, one producer", value: 22, color: CHART_AMOUNT },
                { id: "independent", label: "Two or more independent producers", value: 4, color: CHART_AMOUNT_STRONG },
              ]}
            />
          ),
        },
      ],
    },
    {
      name: "AreaCompare",
      file: "src/components/charts/distribution/AreaCompare.tsx",
      purpose: "Sizes of countries as their own outlines on one scale, or of anything else as squares.",
      rule: "Only for land or another real area. A reader judges squares poorly, so every value is printed.",
      examples: [
        { state: "Smallest to largest", wide: true, show: <Areas /> },
        { state: "columns, each place in the color it has on its page", wide: true, show: <AreaColumns /> },
      ],
    },
    {
      name: "ScreeChart",
      file: "src/components/charts/distribution/ScreeChart.tsx",
      purpose: "How much of the variance each principal component carries.",
      rule: "For the appendix of a method.",
      examples: [{ state: "Four components", show: <Scree /> }],
    },
  ],
};
