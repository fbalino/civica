import { postPlace } from "@/lib/country/post-order";
import { cache } from "react";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "./index";
import {
  governmentBodies,
  offices,
  persons,
  terms,
} from "./schema";
import { getChamberCompositions } from "./queries-chamber-composition";
import {
  getGovernmentBodies,
  getLegislativeBodies,
} from "./queries-government-bodies";

/**
 * Every institution, office, and officeholder term recorded for one country,
 * read once per page render. The Government and Leaders sections and the
 * structure API are views of these rows.
 */
const readGovernmentRecords = cache(async (jurisdictionId: string) => {
  const inCountry = eq(governmentBodies.jurisdictionId, jurisdictionId);
  const [bodies, officeRows, termRows] = await Promise.all([
    getGovernmentBodies(jurisdictionId),
    db
      .select({ office: offices })
      .from(offices)
      .innerJoin(governmentBodies, eq(offices.bodyId, governmentBodies.id))
      .where(inCountry)
      // display_order preserves the CIA "World Leaders" list order for cabinet
      // offices (protocol/seniority, not alphabetical). ASC NULLS LAST in
      // Postgres, so legacy offices with a null order sort after. The org
      // chart's sortRoles() re-groups by rank but is a STABLE sort, so within
      // a rank (e.g. all cabinet ministers) this order is preserved.
      .orderBy(asc(offices.displayOrder), asc(offices.name), asc(offices.id)),
    db
      .select({ term: terms, person: persons })
      .from(terms)
      .innerJoin(persons, eq(terms.personId, persons.id))
      .innerJoin(offices, eq(terms.officeId, offices.id))
      .innerJoin(governmentBodies, eq(offices.bodyId, governmentBodies.id))
      .where(inCountry)
      .orderBy(desc(terms.startDate), asc(persons.name), asc(terms.id)),
  ]);
  return {
    bodies,
    offices: officeRows.map((row) => row.office),
    terms: termRows,
  };
});

export async function getGovernmentStructure(jurisdictionId: string) {
  const records = await readGovernmentRecords(jurisdictionId);
  return {
    bodies: records.bodies,
    offices: records.offices,
    currentTerms: records.terms.filter(({ term }) => term.isCurrent),
  };
}

/**
 * Institutions, offices and officeholders, with each chamber's party seats
 * under the shared `chamber-composition/v1` rule, keyed by body id.
 */
export async function getGovernmentHierarchy(jurisdictionId: string) {
  const [structure, compositions] = await Promise.all([
    getGovernmentStructure(jurisdictionId),
    getChamberCompositions(jurisdictionId),
  ]);
  return { ...structure, compositions };
}

export async function getLegislatureComposition(jurisdictionId: string) {
  const [bodies, compositions] = await Promise.all([
    getLegislativeBodies(jurisdictionId),
    getChamberCompositions(jurisdictionId),
  ]);
  return bodies.map((body) => ({ body, composition: compositions.get(body.id) }));
}

/** Number of recorded officeholder terms for one country, without loading the rows. */
export async function getLeaderTermCount(jurisdictionId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(terms)
    .innerJoin(persons, eq(terms.personId, persons.id))
    .innerJoin(offices, eq(terms.officeId, offices.id))
    .innerJoin(governmentBodies, eq(offices.bodyId, governmentBodies.id))
    .where(eq(governmentBodies.jurisdictionId, jurisdictionId));
  return row?.count ?? 0;
}

export async function getLeaderTimeline(jurisdictionId: string) {
  const { offices: allOffices, terms: allTerms } =
    await readGovernmentRecords(jurisdictionId);
  const officeById = new Map(allOffices.map((office) => [office.id, office]));

  // Layered ordering: rank by office type first (Head of State, Head of
  // Government, deputy, cabinet, legislative leader, other), then by start
  // date within rank, so a recently confirmed cabinet member never sits above
  // the head of state.
  const OFFICE_RANK: Record<string, number> = {
    head_of_state: postPlace("head_of_state"),
    head_of_government: postPlace("head_of_government"),
    deputy_head: 2,
    cabinet: 3,
    legislative_leader: 4,
    // The stored office_type for chief justices is `judicial_leader`, not
    // `judicial` — the bare `judicial` key never matched, so chief justices
    // fell to the `?? 99` "unknown" rank and sorted last. Key on the real
    // stored value (the legacy `judicial` alias is kept, harmless).
    judicial_leader: 5,
    judicial: 5,
    // CIA World Leaders cabinet import (P4) office_type tags — rank after the
    // legislative/judicial leadership so the Leaders list reads top-down.
    central_bank: 6,
    diplomatic: 7,
    official: 8,
  };
  const rankOf = (t: string | null | undefined) =>
    OFFICE_RANK[t ?? "unknown"] ?? 99;

  const enriched = allTerms.map((t) => {
    const office = officeById.get(t.term.officeId);
    return {
      personName: t.person.name,
      photoUrl: t.person.photoUrl,
      // P2 media enrichment (Wikidata P18 portrait + P569 birthdate). The
      // photo columns carry per-file Commons attribution; the renderer builds
      // the CDN thumbnail via wikimediaUrl(photoUrl). All nullable — a leader
      // with no free portrait keeps photoUrl null → monogram fallback.
      dateOfBirth: t.person.dateOfBirth,
      photoLicense: t.person.photoLicense,
      photoCredit: t.person.photoCredit,
      officeName: office?.name ?? "Unknown",
      officeType: office?.officeType ?? "unknown",
      partyName: t.term.partyName,
      partyColor: t.term.partyColor,
      startDate: t.term.startDate,
      endDate: t.term.endDate,
      isCurrent: t.term.isCurrent,
    };
  });

  enriched.sort((a, b) => {
    // Current leaders always before past leaders.
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    const ra = rankOf(a.officeType);
    const rb = rankOf(b.officeType);
    if (ra !== rb) return ra - rb;
    // Within the same office rank, newer first.
    const aT = a.startDate ? new Date(a.startDate).getTime() : 0;
    const bT = b.startDate ? new Date(b.startDate).getTime() : 0;
    return bT - aT;
  });

  return enriched;
}
