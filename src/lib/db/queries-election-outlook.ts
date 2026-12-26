import { cache } from "react";
import { asc, eq, inArray, ne, sql } from "drizzle-orm";

import { electionOutlook, NO_ELECTIONS, type CountryElections } from "@/lib/country/elections";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { calendarDate } from "@/lib/elections/date-status";
import { readerName } from "@/lib/jurisdictions/reader-names";
import { db } from "./index";
import { getCountryElections, getQualifiedElections, type QualifiedElection } from "./queries-elections";
import { getFactbookGovernmentSection } from "./queries-factbook";
import { getLegislativeBodies } from "./queries-government-bodies";
import { getJurisdictionById } from "./queries-jurisdictions";
import { countryFactbookSections, governmentBodies, jurisdictions } from "./schema";

const EXECUTIVE = ["most recent election date", "expected date of next election", "election/appointment process", "election results", "cabinet", "chief of state", "head of government"] as const;
const CHAMBER = ["legislature name", "chamber name", "number of seats", "term in office", "scope of elections", "electoral system", "most recent election date", "expected date of next election"] as const;
const HEADINGS = [["Executive branch", EXECUTIVE], ["Legislative branch", CHAMBER], ["Legislative branch - lower chamber", CHAMBER], ["Legislative branch - upper chamber", CHAMBER]] as const;

/** The lines of the Factbook's Government section that date a vote or say who casts it. The whole section is long. */
const governmentLines = sql<Record<string, Record<string, unknown> | null>>`jsonb_build_object(${sql.join(
  HEADINGS.flatMap(([heading, fields]) => [
    sql`${heading}::text`,
    sql`jsonb_build_object(${sql.join(fields.flatMap((field) => [sql`${field}::text`, sql`${countryFactbookSections.sectionData} -> ${heading}::text -> ${field}::text`]), sql`, `)})`,
  ]),
  sql`, `,
)})`;

export interface ElectionOutlook extends CountryElections {
  place: { slug: string; name: string; iso2: string | null; continent: string | null; isState: boolean };
}

export interface ElectionOutlookPlace {
  id: string;
  slug: string;
  name: string;
  iso2: string | null;
  continent: string | null;
  type: string;
}

export interface ElectionOutlookBody {
  id: string;
  jurisdictionId: string;
  name: string;
  chamberType: string | null;
}

/**
 * Every vote behind and ahead of a country, by `electionOutlook`: the one
 * reading behind the country page, its data tab, /elections, /compare, and the
 * home page, so that no two of them can give one vote two dates.
 */
export async function getElectionOutlooks({
  ids,
  rows,
  places: knownPlaces,
  bodies: knownBodies,
  governments: knownGovernments,
  today = calendarDate(new Date()),
}: {
  /** Leave it out for every place on record. */
  ids?: readonly string[];
  /** The qualified elections, where the page has read them already. */
  rows?: readonly QualifiedElection[] | Promise<readonly QualifiedElection[]>;
  /** Already-read jurisdiction rows, to avoid re-reading `jurisdictions`. */
  places?: readonly ElectionOutlookPlace[] | Promise<readonly ElectionOutlookPlace[]>;
  /** Already-read legislative bodies, to avoid re-reading `government_bodies`. */
  bodies?: readonly ElectionOutlookBody[] | Promise<readonly ElectionOutlookBody[]>;
  /** Already-read Factbook Government sections by jurisdiction id. */
  governments?: ReadonlyMap<string, unknown> | Promise<ReadonlyMap<string, unknown>>;
  today?: string;
} = {}): Promise<Map<string, ElectionOutlook>> {
  if (ids?.length === 0) return new Map();
  const [places, bodies, government, elections] = await Promise.all([
    knownPlaces ??
      db
        .select({ id: jurisdictions.id, slug: jurisdictions.slug, name: jurisdictions.name, iso2: jurisdictions.iso2, continent: jurisdictions.continent, type: jurisdictions.type })
        .from(jurisdictions)
        .where(ids ? inArray(jurisdictions.id, [...ids]) : ne(sql`LOWER(${jurisdictions.name})`, "none")),
    knownBodies ??
      db
        .select({ id: governmentBodies.id, jurisdictionId: governmentBodies.jurisdictionId, name: governmentBodies.name, chamberType: governmentBodies.chamberType })
        .from(governmentBodies)
        .where(sql`${eq(governmentBodies.branch, "legislative")}${ids ? sql` AND ${inArray(governmentBodies.jurisdictionId, [...ids])}` : sql``}`)
        .orderBy(asc(governmentBodies.hierarchyLevel), asc(governmentBodies.name), asc(governmentBodies.id)),
    knownGovernments ??
      db
        .select({ id: countryFactbookSections.jurisdictionId, government: governmentLines })
        .from(countryFactbookSections)
        .where(sql`${eq(countryFactbookSections.sectionName, "government")}${ids ? sql` AND ${inArray(countryFactbookSections.jurisdictionId, [...ids])}` : sql``}`)
        .then((sections) => new Map(sections.map((section) => [section.id, section.government]))),
    rows ?? getQualifiedElections({ jurisdictionIds: ids }),
  ]);
  const bodiesOf = Map.groupBy(bodies, ({ jurisdictionId }) => jurisdictionId);
  const electionsOf = Map.groupBy(elections, ({ election }) => election.jurisdictionId);
  return new Map(
    places.map(({ id, slug, name: stored, iso2, continent, type }) => {
      const name = readerName(slug, stored);
      const elections = electionOutlook({
        place: name,
        rows: electionsOf.get(id) ?? [],
        bodies: bodiesOf.get(id) ?? [],
        government: government.get(id),
        isOwnState: type !== "dependency_or_territory" && type !== "aggregate_or_special_area",
        today,
        edition: CIA_FACTBOOK_RETRIEVED_AT,
      });
      return [id, { ...elections, place: { slug, name, iso2, continent, isState: type === "sovereign_state" } }];
    }),
  );
}

/** One country's outlook, read once per page render from shared cached reads. */
export const getElectionOutlook = cache(async (id: string): Promise<CountryElections> => {
  const [place, bodies, government, rows] = await Promise.all([
    getJurisdictionById(id),
    getLegislativeBodies(id),
    getFactbookGovernmentSection(id),
    getCountryElections(id),
  ]);
  if (!place) return NO_ELECTIONS;
  const outlooks = await getElectionOutlooks({
    ids: [id],
    places: [place],
    bodies,
    governments: new Map([[id, government]]),
    rows,
  });
  return outlooks.get(id) ?? NO_ELECTIONS;
});
