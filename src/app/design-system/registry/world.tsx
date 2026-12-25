import {
  CoverageMatrix,
  ElectionCalendar,
  incomeLayer,
  LocatorMap,
  MembershipMap,
  StateTiles,
  WorldMap,
  type Contest,
  type MapLayer,
  type Roster,
} from "@/components/charts/world";
import { CHART_SEQUENTIAL } from "@/lib/charts";
import { getMembersOfOrg } from "@/lib/data/international-organizations";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { MAP_COUNTRIES } from "@/lib/jurisdictions/map-countries";
import { ORGANIZATION_MEMBERSHIP_SOURCES } from "@/lib/organizations/membership-release";
import { CAPTURED, DATA, FactbookSource } from "./chart-data";
import excerpt from "./fixtures/world.json";
import type { RegistryGroup } from "./types";

const STATES = MAP_COUNTRIES.filter(({ uncounted }) => !uncounted).map(({ iso3, name, href }) => ({ iso3, name, href: href! }));
const codeBySlug = new Map(directory.rows.map(({ slug, iso3 }) => [slug, iso3]));

const income = incomeLayer({
  values: excerpt.incomeGroup.byIso3,
  source: (
    <>
      Source: <a href="https://datahelpdesk.worldbank.org/knowledgebase/articles/906519">World Bank country classifications</a>, fiscal
      year 2026. CC BY 4.0.
    </>
  ),
});

const BANDS = [
  { from: 0, label: "Under 65 years" },
  { from: 65, label: "65 to 69.9" },
  { from: 70, label: "70 to 74.9" },
  { from: 75, label: "75 to 79.9" },
  { from: 80, label: "80 and over" },
];
const lifeExpectancy: MapLayer = {
  id: "life-expectancy",
  label: "Life expectancy",
  subject: "Life expectancy",
  classes: BANDS.map(({ from, label }, i) => ({ key: String(from), label, color: CHART_SEQUENTIAL[i] })),
  values: Object.fromEntries(
    DATA.lifeExpectancy.map(([slug, , , years]) => [codeBySlug.get(String(slug)), String(BANDS.findLast(({ from }) => Number(years) >= from)?.from)]),
  ),
  source: <>{FactbookSource} Civica set the five bands.</>,
};

function rosterOf(id: string, publishedCount?: number): Roster {
  const members = getMembersOfOrg(id).map(({ countryId, joinYear }) => ({
    iso3: countryId.toUpperCase(),
    note: ORGANIZATION_MEMBERSHIP_SOURCES[id].dateCoverage === "unavailable" ? undefined : `Joined ${joinYear}`,
  }));
  return ORGANIZATION_MEMBERSHIP_SOURCES[id].coverage === "complete" ? { coverage: "complete", members } : { coverage: "partial", members, publishedCount };
}

const euRoster = rosterOf("eu");

const RosterSource = ({ id }: { id: string }) => (
  <>
    Source: <a href={ORGANIZATION_MEMBERSHIP_SOURCES[id].url}>{ORGANIZATION_MEMBERSHIP_SOURCES[id].label}</a>.
  </>
);

const contests: Contest[] = DATA.elections
  .filter(({ date }) => Number(date.slice(0, 4)) < 2030)
  .map(({ country, type, date }) => ({
    id: `${country} ${type} ${date}`,
    country,
    contest: type === "presidential" ? "Presidential" : "Legislative",
    branch: type === "presidential" ? "executive" : "legislative",
    date,
    basis: date.length > 4 ? "Tentative source date" : "Projected from the length of the term",
    tentative: true,
  }));

const EXAMPLE_CONTESTS: Contest[] = [
  { id: "a", country: "Country A", contest: "Presidential", date: "2027-03-14", basis: "Set by the electoral authority" },
  { id: "b", country: "Country B", contest: "Legislative", date: "2027-05", basis: "Announced by the government" },
  { id: "c", country: "Country C", contest: "Legislative", date: "2027-09-05", basis: "Tentative source date", tentative: true, elsewhere: [{ date: "2027-10-24", source: "A second publisher" }] },
  { id: "d", country: "Country D", contest: "Presidential", date: 2027, basis: "Projected from the length of the term" },
  { id: "e", country: "Country E", contest: "Legislative", date: 2028, basis: "Projected from the length of the term" },
];

const { coverage } = excerpt;
const statesMissingParties = coverage.continents.reduce((sum, { size, held }) => sum + size - held.parties, 0);

export const world: RegistryGroup = {
  id: "world",
  title: "The world and its records",
  intro: "Classes on a map, members of an organization, gaps in the record, and the election calendar. A map always says who counted, and what it does not count.",
  entries: [
    {
      name: "WorldMap",
      file: "src/components/charts/world/WorldMap.tsx",
      purpose: "Countries colored by the class a publisher gives them.",
      rule: "Only a publisher's own classes, or bands the figure says Civica set. Name every layer's source, and give each layer its own finding, so that the title never speaks of another. Where there is no value, the hatch, never a color. When small states matter as much as large ones, use StateTiles.",
      examples: [
        {
          state: "Two layers",
          wide: true,
          show: (
            <WorldMap
              title="Most low-income states are in Africa"
              description="Select a class to isolate it, or a country to read it. The World Bank publishes its groups in this order."
              countries={MAP_COUNTRIES}
              scopeLabel="Sovereign states"
              layers={[income, lifeExpectancy]}
            />
          ),
        },
      ],
    },
    {
      name: "StateTiles",
      file: "src/components/charts/world/StateTiles.tsx",
      purpose: "One tile for one sovereign state, whatever its size, on a map, by class, or from A to Z.",
      rule: "For a page about all states at once, where small ones matter as much as large ones. Use WorldMap to show where things are, and CountryDirectory when territories belong in the list. It takes the same layers as WorldMap.",
      examples: [
        {
          state: "By World Bank income group. On a phone it shows the world, one part of it, one class, or one letter",
          wide: true,
          show: (
            <StateTiles
              states={STATES}
              layers={[incomeLayer({ values: excerpt.incomeGroup.byIso3, source: `World Bank, ${excerpt.incomeGroup.release}. Civica counted the states in each group.` })]}
            >
              <p>One tile is one sovereign state, whatever its size.</p>
            </StateTiles>
          ),
        },
      ],
    },
    {
      name: "MembershipMap",
      file: "src/components/charts/world/MembershipMap.tsx",
      purpose: "Who belongs to an organization.",
      rule: "Say whether the roster is complete. Only then may a state be drawn as not a member; with a partial roster the others are not known.",
      examples: [
        {
          state: "A complete roster, opened on its region",
          wide: true,
          show: (
            <MembershipMap
              title={`${euRoster.members.length} states make up the European Union`}
              description="Members of the European Union. The roster is complete, so every other state is not a member."
              source={<RosterSource id="eu" />}
              countries={MAP_COUNTRIES}
              scopeLabel="Sovereign states"
              roster={euRoster}
              defaultView="europe"
            />
          ),
        },
        {
          state: "A partial roster",
          wide: true,
          show: (
            <MembershipMap
              title="Members of the United Nations on record in Civica"
              source={<RosterSource id="un" />}
              countries={MAP_COUNTRIES}
              scopeLabel="Sovereign states"
              roster={rosterOf("un", 193)}
            />
          ),
        },
      ],
    },
    {
      name: "LocatorMap",
      file: "src/components/charts/world/LocatorMap.tsx",
      purpose: "Where a country lies.",
      rule: "Beside a name, never for data: a WorldMap colors countries by value. A country too small to see is ringed.",
      examples: [
        { state: "In a continent", show: <LocatorMap iso3="TCD" name="Chad" /> },
        { state: "Too small to see", show: <LocatorMap iso3="MLT" name="Malta" /> },
        { state: "Across two continents", show: <LocatorMap iso3="RUS" name="Russia" /> },
      ],
    },
    {
      name: "CoverageMatrix",
      file: "src/components/charts/world/CoverageMatrix.tsx",
      purpose: "Where Civica's own record has gaps.",
      rule: "It counts what is missing and grades the record, never the countries. Civica counted it, so its date is printed. Set counts=\"held\" where the columns are named by what they hold: a cell then prints that, out of how many, and the shade is still what is missing.",
      examples: [
        {
          state: "By continent",
          wide: true,
          show: (
            <CoverageMatrix
              title={`Party seats are missing for ${statesMissingParties} states, more than any other record`}
              description="The number in a cell is how many states have no value. It grades Civica’s records, not the countries."
              source={<>Source: Civica Atlas. Civica counted its own records on {CAPTURED}.</>}
              unit="states"
              groupLabel="Continent"
              groups={coverage.continents.map((continent) => ({ ...continent, short: continent.label.replace(/^(N|S)\w+ America/, "$1. Am.") }))}
              fields={coverage.fields}
            />
          ),
        },
        {
          state: "By what is held",
          wide: true,
          show: (
            <CoverageMatrix
              title="Every kind of fact is on record, and few have a second source"
              description="Invented counts. A cell says how many are held, and its color says how many are missing."
              source="Invented numbers, for this page only. No country is described."
              unit="kinds of fact"
              groupLabel="Subject"
              counts="held"
              groups={[
                { id: "geography", label: "Geography", size: 11, held: { held: 11, several: 1 } },
                { id: "people", label: "People", size: 16, held: { held: 15, several: 9 } },
                { id: "economy", label: "Economy", size: 37, held: { held: 34, several: 31 } },
              ]}
              fields={[{ id: "held", label: "On record" }, { id: "several", label: "Several sources" }]}
            />
          ),
        },
      ],
    },
    {
      name: "ElectionCalendar",
      file: "src/components/charts/world/ElectionCalendar.tsx",
      purpose: "Elections month by month, each written only as exactly as its date is known.",
      rule: "A cell for each month, with a bar of one piece for each vote, so that a crowded month is seen at once. A round mark has its day, a long one only the month, and a year alone is listed under the calendar. An open mark is a date nobody has settled. A date another source gives has its own mark in its own month. Start at the present month, and show 12 or 24 so that the rows are full at every width. On a phone it is a list. Give every contest its branch to color it.",
      examples: [
        {
          state: "Two years of contests, all tentative",
          wide: true,
          show: (
            <ElectionCalendar
              title={`${contests.filter(({ date }) => String(date).length > 4).length} national contests have a day on record, none of them settled`}
              description="National elections from August 2026. The source calls every one of these dates tentative. The other contests are known only by their year."
              source={<>Source: Civica Atlas election calendar, audited July 12, 2026. Days from Wikidata, CC0. Excerpt captured {CAPTURED}.</>}
              contests={contests}
              from="2026-08"
              to="2028-08"
              marker={{ date: DATA.captured.date, label: `Read on ${CAPTURED}` }}
            />
          ),
        },
        {
          state: "Three ways to know a date",
          wide: true,
          show: (
            <ElectionCalendar
              title="Example: three ways to know a date"
              description="A round mark is a day, a long one a month, and a year alone stays off the calendar. An open mark is not settled. A second publisher puts one vote in another month."
              source="Invented contests, to show the form."
              contests={EXAMPLE_CONTESTS}
              from="2027"
              to="2028"
            />
          ),
        },
      ],
    },
  ],
};
