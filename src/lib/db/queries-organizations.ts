import { eq, ne, asc, sql, and } from "drizzle-orm";
import { countryMemberships } from "@/lib/organizations/roster";
import { db } from "./index";
import { readerNameColumn } from "./reader-name";
import {
  organizations,
  organizationMemberships,
  jurisdictions,
} from "./schema";

// ---------------------------------------------------------------------------
// Organizations (international memberships) — enriched read layer for the
// Among all states tab's Organizations section.
//
// The shared `getInternationalMemberships` below returns the
// minimum a row needs (org id/name/type, role, joinDate). This section-local
// query deepens that: it also pulls the org's structural facts that already
// live in the `organizations` table (founded year, total member count, HQ
// country, Wikidata QID) and resolves the HQ slug to a display name, plus —
// in one extra round-trip — a small set of notable fellow members per org so
// the section can show real co-membership context.
//
// Every field below is a real column; nothing is generated. Where a column is
// null (e.g. G7/G20 carry no HQ country), the UI degrades to an honest
// "no source" / omitted slot rather than inventing a value.
// ---------------------------------------------------------------------------

export interface OrgMembershipDetail {
  orgId: string;
  orgSlug: string;
  /** Short name / abbreviation, e.g. "NATO". */
  orgName: string;
  /** Expanded name, e.g. "North Atlantic Treaty Organization". */
  orgFullName: string;
  /** security | regional | trade | un | cultural | … */
  orgType: string;
  /** Year the organization was founded (null if unknown). */
  foundedYear: number | null;
  /**
   * Total members of the organization as seeded (e.g. NATO 32, UN 249).
   * This is the org-wide count, NOT this country's membership.
   */
  totalMembers: number | null;
  /** HQ host jurisdiction slug, when known (e.g. "belgium"). */
  hqSlug: string | null;
  /** HQ host display name resolved from the slug (e.g. "Belgium"). */
  hqName: string | null;
  /** Wikidata QID for an external authority link (e.g. "Q7184"). */
  wikidataQid: string | null;
  /** This country's accession date (date string) — never null in the seed. */
  joinDate: string | null;
  joinDatePrecision: "day" | "year" | "unknown";
  endDate: string | null;
  endDatePrecision: "day" | "year" | "unknown";
  /** founding | permanent | observer | null. */
  role: string | null;
  status: "current" | "former" | "withdrawn" | "suspended";
  disputed: boolean;
  /** Null when the row comes from a publisher's list, not a stored release. */
  sourceId: string | null;
  sourceUrl: string;
  sourceLicense: string;
  sourceRetrievedAt: string;
  upstreamVintage: string;
}

export interface OrgCoMember {
  name: string;
  slug: string;
  role: string | null;
}

export interface OrgCoMembership {
  /** A few notable fellow members of the org (curated-major first). */
  notable: OrgCoMember[];
  /** True total count of OTHER members in the org (excludes this country). */
  others: number;
}

export interface CountryOrganizationsData {
  memberships: OrgMembershipDetail[];
  /** orgId → co-membership context. Only populated for orgs worth showing. */
  coMembership: Record<string, OrgCoMembership>;
  /** Orgs whose HQ this country hosts (display names), e.g. ["UNESCO", …]. */
  hostsOrgs: { name: string; slug: string }[];
}

// Major powers / large blocs surfaced first when listing notable co-members.
// This is purely a display-ordering hint over REAL members — it never adds a
// country that is not actually in the org. Anything not in this list falls
// back to alphabetical order.
const NOTABLE_PRIORITY: Record<string, number> = {
  "united-states": 0,
  china: 1,
  japan: 2,
  germany: 3,
  india: 4,
  "united-kingdom": 5,
  france: 6,
  italy: 7,
  brazil: 8,
  canada: 9,
  russia: 10,
  "south-korea": 11,
  australia: 12,
  spain: 13,
  mexico: 14,
};

const MAX_NOTABLE = 5;
// Above this size an org is effectively universal (UN/IMF/WHO/WTO/IAEA/UNESCO,
// all ~249 members). Co-membership context there is noise — "alongside 248
// others" tells the reader nothing — so we skip it for those orgs and let the
// UI lean on the total-member scale figure instead.
const UNIVERSAL_THRESHOLD = 120;

/**
 * Enriched memberships + co-membership context + HQ-host list for one country.
 * One country in, fully shaped out. Pre-sorted by (type, name) to
 * match the section's grouped layout.
 */
export async function getCountryOrganizationsData(country: {
  id: string;
  iso3: string | null;
}): Promise<CountryOrganizationsData> {
  const jurisdictionId = country.id;
  // 1. This country's memberships, joined to org structural facts and the
  //    HQ-host jurisdiction name (LEFT JOIN — HQ slug may be null or may not
  //    resolve to a jurisdiction).
  const hq = sql`hq_juris`;
  const rows = await db
    .select({
      orgId: organizations.id,
      orgSlug: organizations.slug,
      orgName: organizations.name,
      orgFullName: organizations.fullName,
      orgType: organizations.type,
      foundedYear: organizations.foundedYear,
      totalMembers: organizations.memberCount,
      hqSlug: organizations.hqCountry,
      hqName: sql<string | null>`${hq}.name`,
      wikidataQid: organizations.wikidataQid,
      joinDate: organizationMemberships.joinDate,
      joinDatePrecision: organizationMemberships.joinDatePrecision,
      endDate: organizationMemberships.endDate,
      endDatePrecision: organizationMemberships.endDatePrecision,
      role: organizationMemberships.role,
      status: organizationMemberships.status,
      disputed: organizationMemberships.disputed,
      sourceId: organizationMemberships.sourceId,
      sourceUrl: organizationMemberships.sourceUrl,
      sourceLicense: organizationMemberships.sourceLicense,
      sourceRetrievedAt: organizationMemberships.sourceRetrievedAt,
      upstreamVintage: organizationMemberships.upstreamVintage,
    })
    .from(organizationMemberships)
    .innerJoin(
      organizations,
      eq(organizationMemberships.orgId, organizations.id),
    )
    .leftJoin(
      sql`jurisdictions AS hq_juris`,
      sql`${hq}.slug = ${organizations.hqCountry}`,
    )
    .where(
      and(
        eq(organizationMemberships.jurisdictionId, jurisdictionId),
        ne(organizationMemberships.status, "unverified_legacy"),
      ),
    )
    .orderBy(asc(organizations.type), asc(organizations.name));

  const memberships: OrgMembershipDetail[] = rows.map((r) => ({
    orgId: r.orgId,
    orgSlug: r.orgSlug,
    orgName: r.orgName,
    orgFullName: r.orgFullName,
    orgType: r.orgType,
    foundedYear: r.foundedYear ?? null,
    totalMembers: r.totalMembers ?? null,
    hqSlug: r.hqSlug ?? null,
    hqName: r.hqName ?? null,
    wikidataQid: r.wikidataQid ?? null,
    joinDate:
      r.joinDate == null
        ? null
        : typeof r.joinDate === "string"
          ? r.joinDate
          : new Date(r.joinDate).toISOString().slice(0, 10),
    joinDatePrecision: r.joinDatePrecision as "day" | "year" | "unknown",
    endDate:
      r.endDate == null
        ? null
        : typeof r.endDate === "string"
          ? r.endDate
          : new Date(r.endDate).toISOString().slice(0, 10),
    endDatePrecision: r.endDatePrecision as "day" | "year" | "unknown",
    role: r.role ?? null,
    status: r.status as "current" | "former" | "withdrawn" | "suspended",
    disputed: r.disputed,
    sourceId: r.sourceId,
    sourceUrl: r.sourceUrl!,
    sourceLicense: r.sourceLicense!,
    sourceRetrievedAt: new Date(r.sourceRetrievedAt!).toISOString(),
    upstreamVintage: r.upstreamVintage!,
  }));

  // 2. Co-membership context. Only worth fetching for non-universal orgs that
  //    this country actually belongs to.
  const eligible = memberships.filter(
    (m) =>
      (m.totalMembers ?? 0) > 1 && (m.totalMembers ?? 0) <= UNIVERSAL_THRESHOLD,
  );

  const coMembership: Record<string, OrgCoMembership> = {};

  if (eligible.length > 0) {
    const eligibleOrgIds = eligible.map((m) => m.orgId);
    // All fellow members (excluding this country) across the eligible orgs in
    // one round-trip. Bounded set (≤ ~36 per org × a handful of orgs).
    const fellows = await db
      .select({
        orgId: organizationMemberships.orgId,
        name: readerNameColumn,
        slug: jurisdictions.slug,
        role: organizationMemberships.role,
      })
      .from(organizationMemberships)
      .innerJoin(
        jurisdictions,
        eq(organizationMemberships.jurisdictionId, jurisdictions.id),
      )
      .where(
        and(
          sql`${organizationMemberships.orgId} IN ${eligibleOrgIds}`,
          ne(organizationMemberships.jurisdictionId, jurisdictionId),
          eq(organizationMemberships.status, "current"),
        ),
      );

    const byOrg = new Map<string, OrgCoMember[]>();
    for (const f of fellows) {
      const list = byOrg.get(f.orgId) ?? [];
      list.push({ name: f.name, slug: f.slug, role: f.role ?? null });
      byOrg.set(f.orgId, list);
    }

    for (const m of eligible) {
      const all = byOrg.get(m.orgId) ?? [];
      if (all.length === 0) continue;
      const sorted = [...all].sort((a, b) => {
        const pa = NOTABLE_PRIORITY[a.slug];
        const pb = NOTABLE_PRIORITY[b.slug];
        if (pa != null && pb != null) return pa - pb;
        if (pa != null) return -1;
        if (pb != null) return 1;
        return a.name.localeCompare(b.name);
      });
      coMembership[m.orgId] = {
        notable: sorted.slice(0, MAX_NOTABLE),
        others: all.length,
      };
    }
  }

  // 3. Orgs whose HQ this country hosts (e.g. France hosts UNESCO, OECD, …).
  const hostsOrgs = await db
    .select({ name: organizations.name, slug: organizations.slug })
    .from(organizations)
    .innerJoin(jurisdictions, eq(organizations.hqCountry, jurisdictions.slug))
    .where(eq(jurisdictions.id, jurisdictionId))
    .orderBy(asc(organizations.name));

  return {
    memberships: withCheckedRoster(memberships, country.iso3),
    coMembership,
    hostsOrgs,
  };
}

/**
 * Stored rows brought up to the checked rosters. The rosters carry corrections
 * the stored release predates (Nicaragua left the OAS in 2023) and the whole
 * UN list, so they win where both speak and add what storage lacks.
 */
export function withCheckedRoster(
  stored: readonly OrgMembershipDetail[],
  iso3: string | null,
): OrgMembershipDetail[] {
  const byOrg = new Map(stored.map((row) => [row.orgSlug, row]));
  const yearDate = (year: number | null) => (year ? `${year}-01-01` : null);
  for (const entry of countryMemberships(iso3)) {
    const { organization, organizationSlug, member, source } = entry;
    const row = byOrg.get(organizationSlug);
    byOrg.set(organizationSlug, {
      orgId: row?.orgId ?? organization.id,
      orgSlug: organizationSlug,
      orgName: row?.orgName ?? organization.name,
      orgFullName: row?.orgFullName ?? organization.fullName,
      orgType: row?.orgType ?? organization.type,
      foundedYear: row?.foundedYear ?? organization.foundedYear,
      totalMembers: row?.totalMembers ?? organization.memberCount ?? null,
      hqSlug: row?.hqSlug ?? null,
      hqName: row?.hqName ?? null,
      wikidataQid: row?.wikidataQid ?? null,
      joinDate: yearDate(member.joinYear),
      joinDatePrecision: member.joinYear ? "year" : "unknown",
      endDate: yearDate(member.endYear),
      endDatePrecision: member.endYear ? "year" : "unknown",
      role: member.role,
      status: member.status,
      disputed: row?.disputed ?? false,
      sourceId: source.release?.sourceId ?? null,
      sourceUrl: source.url,
      sourceLicense: source.license,
      sourceRetrievedAt: source.retrievedAt,
      upstreamVintage: source.vintage,
    });
  }
  return [...byOrg.values()].sort(
    (a, b) =>
      a.orgType.localeCompare(b.orgType) || a.orgName.localeCompare(b.orgName),
  );
}

export interface InternationalMembershipRow {
  jurisdictionId: string;
  orgId: string;
  orgSlug: string;
  orgName: string;
  orgFullName: string | null;
  orgType: string;
  foundedYear: number | null;
  joinDate: string | Date | null;
  joinDatePrecision?: string | null;
  endDate: string | Date | null;
  endDatePrecision?: string | null;
  role: string | null;
  status: string;
  disputed: boolean;
  sourceId?: string | null;
  sourceUrl: string | null;
  sourceLicense?: string | null;
  sourceRetrievedAt?: string | Date | null;
  upstreamVintage: string | null;
}

const isoDateOnly = (value: string | Date | null): string | null =>
  value == null
    ? null
    : typeof value === "string"
      ? value
      : new Date(value).toISOString().slice(0, 10);

/**
 * Overlay the checked organization rosters over stored rows for several
 * countries through `withCheckedRoster`, so country pages and /compare apply
 * one merge rule and keep stored disputes visible.
 */
export function mergeInternationalMemberships(
  countries: readonly { id: string; iso3: string | null }[],
  stored: readonly InternationalMembershipRow[],
): Array<OrgMembershipDetail & { jurisdictionId: string }> {
  const byCountry = new Map<string, OrgMembershipDetail[]>();
  for (const r of stored) {
    const list = byCountry.get(r.jurisdictionId) ?? [];
    list.push({
      orgId: r.orgId,
      orgSlug: r.orgSlug,
      orgName: r.orgName,
      orgFullName: r.orgFullName ?? r.orgName,
      orgType: r.orgType,
      foundedYear: r.foundedYear ?? null,
      totalMembers: null,
      hqSlug: null,
      hqName: null,
      wikidataQid: null,
      joinDate: isoDateOnly(r.joinDate),
      joinDatePrecision: (r.joinDatePrecision as "day" | "year" | "unknown") ?? "unknown",
      endDate: isoDateOnly(r.endDate),
      endDatePrecision: (r.endDatePrecision as "day" | "year" | "unknown") ?? "unknown",
      role: r.role ?? null,
      status: r.status as "current" | "former" | "withdrawn" | "suspended",
      disputed: r.disputed,
      sourceId: r.sourceId ?? null,
      sourceUrl: r.sourceUrl ?? "",
      sourceLicense: r.sourceLicense ?? "",
      sourceRetrievedAt: r.sourceRetrievedAt ? new Date(r.sourceRetrievedAt).toISOString() : "",
      upstreamVintage: r.upstreamVintage ?? "",
    });
    byCountry.set(r.jurisdictionId, list);
  }
  return countries
    .flatMap((country) =>
      withCheckedRoster(byCountry.get(country.id) ?? [], country.iso3).map(
        (detail) => ({ jurisdictionId: country.id, ...detail }),
      ),
    )
    .sort(
      (a, b) =>
        a.orgType.localeCompare(b.orgType) || a.orgName.localeCompare(b.orgName),
    );
}

/**
 * Organization memberships for a set of jurisdictions, merged with the checked
 * rosters server-side for the unified /compare page's International section.
 */
export async function getInternationalMemberships(
  countries: readonly { id: string; iso3: string | null }[],
) {
  if (countries.length === 0) return [];
  const jurisdictionIds = countries.map((country) => country.id);
  const rows = await db
    .select({
      jurisdictionId: organizationMemberships.jurisdictionId,
      orgId: organizations.id,
      orgSlug: organizations.slug,
      orgName: organizations.name,
      orgFullName: organizations.fullName,
      orgType: organizations.type,
      foundedYear: organizations.foundedYear,
      joinDate: organizationMemberships.joinDate,
      joinDatePrecision: organizationMemberships.joinDatePrecision,
      endDate: organizationMemberships.endDate,
      endDatePrecision: organizationMemberships.endDatePrecision,
      role: organizationMemberships.role,
      status: organizationMemberships.status,
      disputed: organizationMemberships.disputed,
      sourceId: organizationMemberships.sourceId,
      sourceUrl: organizationMemberships.sourceUrl,
      sourceLicense: organizationMemberships.sourceLicense,
      sourceRetrievedAt: organizationMemberships.sourceRetrievedAt,
      upstreamVintage: organizationMemberships.upstreamVintage,
    })
    .from(organizationMemberships)
    .innerJoin(
      organizations,
      eq(organizationMemberships.orgId, organizations.id),
    )
    .where(
      sql`${organizationMemberships.jurisdictionId} IN ${jurisdictionIds}
      AND ${organizationMemberships.status} <> 'unverified_legacy'`,
    )
    .orderBy(asc(organizations.type), asc(organizations.name));
  return mergeInternationalMemberships(countries, rows);
}
