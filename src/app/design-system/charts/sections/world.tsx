import Link from "next/link";

import { ChartFigure } from "@/components/charts";
import {
  CoverageMatrix,
  ElectionCalendar,
  incomeLayer,
  MembershipMap,
  WorldMap,
  type Contest,
  type MapCountry,
  type MapLayer,
  type Roster,
} from "@/components/charts/world";
import { CHART_SEQUENTIAL } from "@/lib/charts";
import { getMembersOfOrg } from "@/lib/data/international-organizations";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { ORGANIZATION_MEMBERSHIP_SOURCES } from "@/lib/organizations/membership-release";
import { CAPTURED, DATA, FactbookSource } from "./data";
import excerpt from "./world-fixtures.json";

const COUNTRIES: MapCountry[] = directory.rows.flatMap(({ slug, name, iso3, statusType }) =>
  iso3 ? [{ iso3, name, href: `/country/${slug}`, uncounted: statusType !== "sovereign_state" }] : [],
);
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

export function WorldSection() {
  return (
    <>
      <div className="chart-gallery__wide">
        <WorldMap
          title="Most low-income states are in Africa"
          description="Select a class to isolate it, or a country to read it. The World Bank publishes its groups in this order."
          countries={COUNTRIES}
          scopeLabel="Sovereign states"
          layers={[income, lifeExpectancy]}
          focus="Low income"
        />
      </div>
      <div className="chart-gallery__wide">
        <ChartFigure
          title="The world by regime, V-Dem Regimes of the World"
          description="The same map, in the four regime colours shown under Colour roles."
          source="Source: V-Dem Institute, Regimes of the World."
          absence={{
            status: "withheld",
            reason: (
              <>
                This reference page leaves the values out until Civica has checked V-Dem’s reuse terms.{" "}
                <Link href="/licensing#rights-manifest">See what each source allows</Link>.
              </>
            ),
          }}
        />
      </div>
      <div className="chart-gallery__wide">
        <MembershipMap
          title={`${euRoster.members.length} states make up the European Union`}
          description="Members of the European Union. The roster is complete, so every other state is not a member."
          source={<RosterSource id="eu" />}
          countries={COUNTRIES}
          scopeLabel="Sovereign states"
          roster={euRoster}
          defaultView="europe"
        />
      </div>
      <div className="chart-gallery__wide">
        <MembershipMap
          title="Members of the United Nations on record in Civica"
          source={<RosterSource id="un" />}
          countries={COUNTRIES}
          scopeLabel="Sovereign states"
          roster={rosterOf("un", 193)}
        />
      </div>
      <div className="chart-gallery__wide">
        <CoverageMatrix
          title={`Party seats are missing for ${statesMissingParties} states, more than any other record`}
          description="The number in a cell is how many states have no value. It grades Civica’s records, not the countries."
          source={<>Source: Civica Atlas. Civica counted its own records on {CAPTURED}.</>}
          unit="states"
          groupLabel="Continent"
          groups={coverage.continents.map((continent) => ({ ...continent, short: continent.label.replace(/^(N|S)\w+ America/, "$1. Am.") }))}
          fields={coverage.fields}
        />
      </div>
      <div className="chart-gallery__wide">
        <ElectionCalendar
          title={`${contests.filter(({ date }) => String(date).length > 4).length} national contests have a day on record before 2029, none of them settled`}
          description="National elections from August 2026. The source calls every one of these dates tentative. The other contests are known only by their year."
          source={<>Source: Civica Atlas election calendar, audited July 12, 2026. Days from Wikidata, CC0. Excerpt captured {CAPTURED}.</>}
          contests={contests}
          from="2026-08"
          to="2029"
          marker={{ date: DATA.captured.date, label: `Read on ${CAPTURED}` }}
        />
      </div>
      <ElectionCalendar
        title="Example: three ways to know a date"
        description="A dot is a day, a bar is a month, and a year alone stays off the calendar. An open mark is not settled."
        source="Invented contests, to show the form."
        contests={EXAMPLE_CONTESTS}
        from="2027"
        to="2028"
      />
    </>
  );
}
