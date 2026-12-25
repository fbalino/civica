import {
  getMemberCount,
  getMembersOfOrg,
  ORGANIZATIONS,
  type MemberRole,
  type Organization,
} from "@/lib/data/international-organizations";
import {
  JURISDICTION_STATUS_REVIEWED_AT,
  UN_MEMBER_ISO3,
} from "@/lib/jurisdictions/status-taxonomy";
import {
  ORGANIZATION_DATABASE_SLUGS,
  ORGANIZATION_MEMBERSHIP_RELEASE_VERSION,
  ORGANIZATION_MEMBERSHIP_RETRIEVED_AT,
  ORGANIZATION_MEMBERSHIP_SOURCE_ID,
  ORGANIZATION_MEMBERSHIP_SOURCES,
  ORGANIZATION_ROSTER_CORRECTIONS,
  releaseOrganizationMembership,
  type OrganizationRosterCoverage,
} from "./membership-release";

export interface RosterMember {
  /** Lower-case ISO alpha-3, as used across the Atlas. */
  countryId: string;
  joinYear: number | null;
  role: MemberRole;
  status: "current" | "withdrawn";
  endYear: number | null;
}

export interface RosterSource {
  label: string;
  url: string;
  license: string;
  /** Day the publisher's list was checked, so also the "as of" date. */
  retrievedAt: string;
  /** Registered source row and release behind every listed member, if one is. */
  release: { sourceId: string; version: string } | null;
  /** The release name, or a plain statement of when the list was checked. */
  vintage: string;
}

export interface OrganizationRoster {
  members: RosterMember[];
  /** `complete`: absence means "not a member". `selected`: it means unknown. */
  coverage: OrganizationRosterCoverage;
  /** Current members: counted when complete, else the publisher's total. */
  memberCount: number;
  source: RosterSource;
}

function releasedMembers(orgId: string): RosterMember[] {
  return getMembersOfOrg(orgId).map((membership) => {
    const { joinYear, status, endYear } =
      releaseOrganizationMembership(membership);
    return {
      countryId: membership.countryId,
      joinYear,
      role: membership.role ?? null,
      status,
      endYear,
    };
  });
}

/**
 * The hand-checked release covers 23 of the UN's 193 members, but
 * `jurisdiction-status/v1` holds the whole UN list from the same UN page, so
 * the UN roster is completed from it. Accession years stay unrecorded for the
 * members that list adds.
 */
function unRoster(): Pick<
  OrganizationRoster,
  "members" | "coverage" | "source"
> {
  const checked = releasedMembers("un");
  const known = new Set(checked.map((member) => member.countryId));
  const added = [...UN_MEMBER_ISO3]
    .map((iso3) => iso3.toLowerCase())
    .filter((countryId) => !known.has(countryId))
    .map((countryId) => ({
      countryId,
      joinYear: null,
      role: null,
      status: "current" as const,
      endYear: null,
    }));
  const { label, url, license } = ORGANIZATION_MEMBERSHIP_SOURCES.un;
  return {
    members: [...checked, ...added],
    coverage: "complete",
    source: {
      label,
      url,
      license,
      retrievedAt: `${JURISDICTION_STATUS_REVIEWED_AT}T00:00:00.000Z`,
      // The organization release holds only the hand-checked members.
      release: null,
      vintage: `publisher list checked ${JURISDICTION_STATUS_REVIEWED_AT}`,
    },
  };
}

function releasedRoster(
  orgId: string,
): Pick<OrganizationRoster, "members" | "coverage" | "source"> {
  const { label, url, license, coverage } =
    ORGANIZATION_MEMBERSHIP_SOURCES[orgId];
  const correction = ORGANIZATION_ROSTER_CORRECTIONS[orgId];
  const members = new Map(
    releasedMembers(orgId).map((member) => [member.countryId, member]),
  );
  for (const change of correction?.changes ?? []) {
    const role = members.get(change.countryId)?.role ?? null;
    members.set(change.countryId, { ...change, role });
  }
  const version = correction
    ? `${ORGANIZATION_MEMBERSHIP_RELEASE_VERSION}, corrected ${correction.checkedAt.slice(0, 10)}`
    : ORGANIZATION_MEMBERSHIP_RELEASE_VERSION;
  return {
    members: [...members.values()],
    coverage,
    source: {
      label: correction?.label ?? label,
      url: correction?.url ?? url,
      license,
      retrievedAt: correction?.checkedAt ?? ORGANIZATION_MEMBERSHIP_RETRIEVED_AT,
      release: { sourceId: ORGANIZATION_MEMBERSHIP_SOURCE_ID, version },
      vintage: version,
    },
  };
}

/**
 * The members Civica can name for an organization, how much of the membership
 * that is, and when it was checked. Every surface that states a membership
 * reads it here: a stored row can lag a correction until the next release is
 * written.
 */
export function organizationRoster(orgId: string): OrganizationRoster {
  const roster = orgId === "un" ? unRoster() : releasedRoster(orgId);
  return {
    ...roster,
    memberCount:
      roster.coverage === "complete"
        ? roster.members.filter((member) => member.status === "current").length
        : getMemberCount(orgId),
  };
}

export interface CountryMembership {
  organization: Organization;
  /** Stable `organizations.slug`. */
  organizationSlug: string;
  member: RosterMember;
  coverage: OrganizationRosterCoverage;
  source: RosterSource;
}

/** Every current or past membership the rosters record for one country. */
export function countryMemberships(iso3: string | null): CountryMembership[] {
  const countryId = iso3?.toLowerCase();
  if (!countryId) return [];
  return ORGANIZATIONS.flatMap((organization) => {
    const { members, coverage, source } = organizationRoster(organization.id);
    const member = members.find((entry) => entry.countryId === countryId);
    return member
      ? [
          {
            organization,
            organizationSlug: ORGANIZATION_DATABASE_SLUGS[organization.id],
            member,
            coverage,
            source,
          },
        ]
      : [];
  });
}

/** Countries sharing the most current memberships with one country. */
export function coMembers(
  iso3: string,
): Array<{ countryId: string; sharedCount: number }> {
  const countryId = iso3.toLowerCase();
  const shared = new Map<string, number>();
  for (const { id } of ORGANIZATIONS) {
    const current = organizationRoster(id)
      .members.filter((member) => member.status === "current")
      .map((member) => member.countryId);
    if (!current.includes(countryId)) continue;
    for (const other of current) {
      if (other !== countryId) shared.set(other, (shared.get(other) ?? 0) + 1);
    }
  }
  return [...shared]
    .map(([id, sharedCount]) => ({ countryId: id, sharedCount }))
    .sort((a, b) => b.sharedCount - a.sharedCount);
}

/**
 * What it means that a country is missing from an organization's roster, by
 * the organization's stable database slug. Only a complete roster can say
 * "not a member", and only for a country it could have named.
 */
export function absenceFromRoster(
  organizationDatabaseSlug: string,
  iso3: string | null,
): "not_a_member" | "not_recorded" {
  if (!iso3) return "not_recorded";
  const orgId = Object.keys(ORGANIZATION_DATABASE_SLUGS).find(
    (id) => ORGANIZATION_DATABASE_SLUGS[id] === organizationDatabaseSlug,
  );
  return orgId && organizationRoster(orgId).coverage === "complete"
    ? "not_a_member"
    : "not_recorded";
}
