import Link from "next/link";

import {
  ChangeDumbbell,
  ChangeSlope,
  EventTrajectories,
  IndicatorPanels,
  TenureOverview,
  TenureTimeline,
  type IndicatorPanel,
  type YearValue,
} from "@/components/charts/time";
import { ruleOfLaw, WGI_RANGE, WgiSource } from "./chart-data";
import { LeaderPortrait } from "@/components/factbook/LeaderPortrait";
import "@/components/factbook/leaders.css";
import leaders from "./fixtures/leaders.json";
import type { RegistryGroup } from "./types";

/*
 * Real figures use World Bank and Wikidata values, whose terms allow it. The
 * other publishers' terms are still under review, so the figures that need
 * them use invented numbers and say so in their title or source line.
 */

const WGI_FORMAT = { digits: 2 } as const;
const INVENTED = "Invented numbers, for this page only. No publisher or country is described.";

/** Straight lines between [year, value] corners, one value a year. */
function invented(corners: readonly (readonly [number, number])[], digits: number, halfInterval?: number): YearValue[] {
  return corners.slice(1).flatMap(([to, end], i) => {
    const [from, start] = corners[i];
    return Array.from({ length: to - from + (i === corners.length - 2 ? 1 : 0) }, (_, k) => {
      const year = from + k;
      const value = Number((start + ((end - start) * k) / (to - from) + Math.sin(year * 1.7) * 10 ** -digits * 0.9).toFixed(digits));
      return halfInterval === undefined ? { year, value } : { year, value, low: Number((value - halfInterval).toFixed(digits)), high: Number((value + halfInterval).toFixed(digits)) };
    });
  });
}

const PANELS: IndicatorPanel[] = [
  {
    id: "institutions",
    measure: "Institutions index",
    publisher: "Publisher A",
    color: "var(--publisher-vdem)",
    range: [0, 1],
    reading: "Higher means more open institutions",
    format: { digits: 2 },
    intervalName: "68% interval",
    values: { example: invented([[1950, 0.22], [1961, 0.25], [1964, 0.46], [1978, 0.52], [1990, 0.31], [1999, 0.28], [2003, 0.6], [2020, 0.57]], 2, 0.06) },
  },
  {
    id: "courts",
    measure: "Courts estimate",
    publisher: "Publisher B",
    color: "var(--publisher-wb)",
    range: [-2.5, 2.5],
    reading: "Higher means stronger courts",
    format: { digits: 2 },
    intervalName: "90% interval",
    values: {
      example: [
        { year: 1985, value: -1.1 },
        { year: 1987, value: -1.3 },
        { year: 1989, value: -0.9 },
        ...invented([[1992, -0.8], [2000, -1.4], [2009, -0.2], [2017, -0.4]], 2),
        { year: 2018, value: -0.35, low: -0.85, high: 0.15 },
      ],
    },
  },
  {
    id: "rating",
    measure: "Rights rating",
    publisher: "Publisher C",
    color: "var(--publisher-fh)",
    range: [1, 7],
    reading: "Lower means freer",
    format: { digits: 1 },
    values: { example: [...invented([[1968, 3.1], [1977, 2.4], [1986, 4.8]], 1), ...invented([[1991, 5.2], [2002, 3.4], [2019, 3.7]], 1)] },
  },
  {
    id: "press",
    measure: "Press score",
    publisher: "Publisher D",
    color: "var(--publisher-ti)",
    range: [0, 100],
    reading: "Higher means a freer press",
    values: {},
    absence: { status: "withheld", reason: "The publisher does not allow republication." },
  },
  {
    id: "integrity",
    measure: "Integrity score",
    publisher: "Publisher E",
    color: "var(--publisher-undp)",
    range: [0, 100],
    reading: "Higher means less perceived corruption",
    format: { digits: 0 },
    intervalFormat: { digits: 1 },
    intervalName: "90% interval",
    values: { example: [...invented([[2006, 31], [2011, 44], [2018, 39]], 0), { year: 2019, value: 41, low: 33.4, high: 48.6 }] },
  },
];

function OneCountry() {
  return (
    <IndicatorPanels
      title="An invented country on five publishers’ own scales"
      description="Each panel keeps the full scale its publisher defines. The line stops where a year has no value, and a late series shows where it begins."
      source={INVENTED}
      countries={[{ key: "example", label: "Example" }]}
      panels={PANELS}
      periods={[{ from: 1978, to: 1999, label: "Emergency law, 1978 to 1999" }]}
    />
  );
}

const compared = ["uruguay", "chile", "venezuela"].flatMap((slug) => ruleOfLaw.find((country) => country.slug === slug) ?? []);

function SeveralCountries() {
  const y2024 = (country: (typeof ruleOfLaw)[number]) =>
    country.years.map((row) => (row.year === 2024 ? { ...row, low: country.y2024.low, high: country.y2024.high } : row));
  return (
    <IndicatorPanels
      title="Venezuela has moved away from Uruguay and Chile"
      description="Three countries on the World Bank’s own scale. Names stand beside the ends of their lines."
      source={WgiSource}
      countries={compared.map(({ slug, name }) => ({ key: slug, label: name }))}
      panels={[
        {
          id: "rl",
          measure: "Rule of Law",
          publisher: "World Bank, Worldwide Governance Indicators",
          range: WGI_RANGE,
          reading: "Higher means stronger rule of law",
          format: WGI_FORMAT,
          intervalName: "90% interval",
          values: Object.fromEntries(compared.map((country) => [country.slug, y2024(country)])),
        },
      ]}
      notes={<p>Civica holds the publisher’s interval for 2024 only.</p>}
    />
  );
}

const at = (country: (typeof ruleOfLaw)[number], year: number) => country.years.find((row) => row.year === year)?.value ?? null;
const change = ruleOfLaw.map((country) => ({ id: country.slug, label: country.name, from: at(country, 2004), to: at(country, 2024), selected: country.slug === "uruguay" }));
const WGI_SCALE = { range: WGI_RANGE, ticks: [-2.5, -1.25, 0, 1.25, 2.5], title: "Rule of Law estimate, −2.5 to 2.5", ends: ["weaker", "stronger"] } as const;

function Dumbbell() {
  return (
    <ChangeDumbbell
      title="Argentina rose most and Venezuela fell furthest in twenty years"
      description="Rule of law in 2004 and 2024, sorted from the largest rise to the largest fall."
      source={WgiSource}
      dates={["2004", "2024"]}
      items={change}
      scale={WGI_SCALE}
      format={WGI_FORMAT}
    />
  );
}

/** A release that states how far each change moves with other end years, and one country without an earlier value. */
function RangedDumbbell() {
  return (
    <ChangeDumbbell
      title="Only the first of these invented changes keeps its direction"
      description="The thin line under each later dot is the range the change takes when the end years move by one."
      source={INVENTED}
      dates={["2010", "2020"]}
      rangeName="Range with neighboring years"
      byDirection
      items={[
        { id: "north", label: "Northland", from: 22, to: 61, range: { low: 28, high: 46 } },
        { id: "south", label: "Southland", from: 48, to: 55, range: { low: -6, high: 15 } },
        { id: "east", label: "Eastland", from: 70, to: 64, range: { low: -17, high: 4 } },
        { id: "west", label: "Westland", from: null, to: 35 },
      ]}
      scale={{ range: [0, 100], title: "Invented score, 0 to 100", ends: ["lower", "higher"] }}
      format={{ digits: 0 }}
    />
  );
}

function Slope() {
  return (
    <ChangeSlope
      title="Uruguay passed Chile between 2004 and 2024"
      description="The same estimates for seven countries. Crossing lines are countries that changed places."
      source={WgiSource}
      dates={["2004", "2024"]}
      items={change.filter(({ id }) => ["uruguay", "chile", "guyana", "brazil", "peru", "bolivia", "venezuela"].includes(id))}
      scale={WGI_SCALE}
      format={WGI_FORMAT}
    />
  );
}

const people = leaders.headsOfState.map(([slug, country, name, start]) => ({
  id: slug as string,
  place: country as string,
  name: name as string,
  start,
  selected: slug === "uruguay",
}));
// Three countries have two heads of state, so a slug alone is not an identity.
const heads = people.map((person, i) => (people.findIndex(({ id }) => id === person.id) === i ? person : { ...person, id: `${person.id}-${i}` }));
const southAmerica = new Set(ruleOfLaw.map(({ slug }) => slug));
const LeaderSource = (
  <>Source: <a href="https://www.wikidata.org/">Wikidata</a>, as shown on <Link href="/leaders">the leaders page</Link>. CC0. Retrieved December 8, 2026.</>
);

function Overview() {
  const starts = heads.flatMap(({ start }) => (start === null ? [] : [Number(String(start).slice(0, 4))]));
  const [dated, recent] = [starts.length, starts.filter((year) => year >= 2022).length];
  return (
    <TenureOverview
      title={`${recent} of ${dated} heads of state took office in 2022 or later`}
      description="One dot for each country’s head of state, over the year they took office. A monarch of several countries has a dot for each."
      source={LeaderSource}
      people={heads}
      asOf={leaders.asOf}
    />
  );
}

function Recent() {
  const near = heads.filter(({ id }) => southAmerica.has(id));
  const starts = near.flatMap(({ start }) => (start === null ? [] : [Number(String(start).slice(0, 4))]));
  return (
    <TenureOverview
      lead
      title={`${starts.filter((year) => year >= 2025).length} of ${starts.length} heads of state in South America took office in 2025 or later`}
      description="One dot for each head of state, over the year they took office. The stronger dots are 2025 or later."
      source={LeaderSource}
      people={near}
      asOf={leaders.asOf}
      named={2}
      since={2025}
    />
  );
}

function OneList() {
  return (
    <TenureTimeline
      title="Eleven of South America’s twelve heads of state took office after 2022"
      description="One row for each head of state, longest in office first."
      source={LeaderSource}
      people={heads.filter(({ id }) => southAmerica.has(id))}
      asOf={leaders.asOf}
    />
  );
}

function Portraits() {
  return (
    <TenureTimeline
      title="Ana Example has been in office longer, since March 2020"
      description="Invented people. For the two or three who lead one country, the name becomes a card."
      source={INVENTED}
      people={[
        { id: "a", name: "Ana Example", office: "President", start: "2020-03-01", portrait: <LeaderPortrait photoFile={null} personName="Ana Example" />, more: "Example Party" },
        { id: "b", name: "Bruno Example", office: "Prime minister", start: "2024-06-12", portrait: <LeaderPortrait photoFile={null} personName="Bruno Example" />, more: "Another Party" },
      ]}
      asOf="2026-12-08"
    />
  );
}

function Precision() {
  return (
    <TenureTimeline
      title="A start date is never drawn more exactly than it was recorded"
      description="Invented people, with starts recorded to the day, the month and the year."
      source={INVENTED}
      people={[
        { id: "a", name: "Ana Example", office: "President", start: "2020-03-01" },
        { id: "b", name: "Bruno Example", office: "Chief justice", start: 2012 },
        { id: "c", name: "Carla Example", office: "Prime minister", start: "2023-06" },
        { id: "d", name: "Diego Example", office: "Speaker", start: "2026-12-01" },
        { id: "e", name: "Elena Example", office: "Attorney general", start: null },
        { id: "f", name: "Franco Example", office: "Central bank governor", start: "2027-01-15" },
      ]}
      asOf="2026-12-08"
    />
  );
}

const days = [-90, -60, -30, -14, 0, 7, 14, 30, 60, 90, 120, 150, 180];
const samples = (values: readonly number[]) => values.map((value, i) => ({ day: days[i], value }));

function Trajectories() {
  return (
    <EventTrajectories
      title="An invented event moves one measure and leaves another alone"
      description="Points added or taken away, from −15 to 10, before and after one event. Each dot is a day that was sampled; the line only joins them."
      source={INVENTED}
      event="Day 0, the event"
      range={[-15, 10]}
      band={{ within: 1, label: "Within 1 of zero, below the smallest step this method names" }}
      window={{ from: -30, to: 90, label: "Days −30 to +90, the stretch that is judged" }}
      rows={[
        { id: "a", label: "First measure", samples: samples([0, 0.2, -0.4, -0.8, -6.2, -9.8, -11.4, -10.6, -8.1, -6, -4.4, -3.1, -2.2]) },
        { id: "b", label: "Second measure", samples: samples([0.1, 0.3, 0.2, 0.1, -0.4, -0.6, -0.7, -0.5, -0.3, -0.2, 0, 0.1, 0.1]) },
        { id: "c", label: "Third measure", samples: [] },
      ]}
    />
  );
}

export const time: RegistryGroup = {
  id: "time",
  title: "Change over time",
  intro: "Time runs left to right on one axis, and a line stops where the publisher has no value. Each publisher keeps its own full scale.",
  entries: [
    {
      name: "IndicatorPanels",
      file: "src/components/charts/time/IndicatorPanels.tsx",
      purpose: "One or a few countries on several publishers' scales, one panel for each.",
      rule: "Never put two publishers on one axis. A panel keeps the whole scale its publisher defines, says which end means what, and names its publisher. A withheld or missing series keeps its panel and gives the reason. For a cell in a table, use Sparkline.",
      examples: [
        { state: "One country, five publishers: gaps, intervals, a late start, a withheld series", wide: true, show: <OneCountry /> },
        { state: "Three countries, one publisher", wide: true, show: <SeveralCountries /> },
      ],
    },
    {
      name: "ChangeDumbbell",
      file: "src/components/charts/time/Change.tsx",
      purpose: "Many countries at two dates, sorted by how much they changed.",
      rule: "For ten or more. Changes are worked out before rounding. The colour marks a direction and never says that it is good.",
      examples: [
        { state: "Two dates, with one country picked out", show: <Dumbbell /> },
        { state: "byDirection, with the range of each change and an earlier value missing", show: <RangedDumbbell /> },
      ],
    },
    {
      name: "ChangeSlope",
      file: "src/components/charts/time/Change.tsx",
      purpose: "A few countries at two dates, to see who passed whom.",
      rule: "Up to about eight, so that every name has room. For more, use ChangeDumbbell.",
      examples: [{ state: "Seven countries", show: <Slope /> }],
    },
    {
      name: "TenureTimeline",
      file: "src/components/charts/time/Tenure.tsx",
      purpose: "How long each person has been in office.",
      rule: "One row for each person, longest first. A start is drawn only as exactly as it was recorded, and a person without one gets no bar. Always say which day it was read. For the two or three who lead one country, give every one a portrait.",
      examples: [
        { state: "Starts known to the day, the month, the year, and not at all", show: <Precision /> },
        { state: "One continent", show: <OneList /> },
        { state: "The leaders of one country, with portraits", wide: true, show: <Portraits /> },
      ],
    },
    {
      name: "TenureOverview",
      file: "src/components/charts/time/Tenure.tsx",
      purpose: "Everyone in office at once, over the year they took it.",
      rule: "For more people than rows can hold. The longest in office are named, each just over its dot, where there is room. When the title counts from a year, give it as since, so the marks show the same count.",
      examples: [
        { state: "Every head of state", wide: true, show: <Overview /> },
        { state: "Counted from a year, with lead", wide: true, show: <Recent /> },
      ],
    },
    {
      name: "EventTrajectories",
      file: "src/components/charts/time/EventTrajectories.tsx",
      purpose: "What several measures did before and after one event.",
      rule: "For research pages. Each dot is a day that was sampled and the line only joins them. Show the window that is judged and the threshold.",
      examples: [{ state: "Three measures, one without samples", wide: true, show: <Trajectories /> }],
    },
  ],
};
