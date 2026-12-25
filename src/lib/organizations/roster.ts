import {
  getMembersOfOrg,
  type MemberRole,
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

export interface OrganizationRoster {
  members: RosterMember[];
  /** `complete`: absence means "not a member". `selected`: it means unknown. */
  coverage: OrganizationRosterCoverage;
  retrievedAt: string;
  /** Registered source row and release behind every listed member, if one is. */
  release: { sourceId: string; version: string } | null;
}

/**
 * The members Civica can name for an organization and how much of the
 * membership that is. The hand-checked release covers 23 of the UN's 193
 * members, but `jurisdiction-status/v1` holds the whole UN list from the same
 * UN page, so the UN roster is completed from it. Accession years stay
 * unrecorded for the members that list adds.
 */
export function organizationRoster(orgId: string): OrganizationRoster {
  const checked: RosterMember[] = getMembersOfOrg(orgId).map((membership) => {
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
  if (orgId !== "un") {
    return {
      members: checked,
      coverage: ORGANIZATION_MEMBERSHIP_SOURCES[orgId].coverage,
      retrievedAt: ORGANIZATION_MEMBERSHIP_RETRIEVED_AT,
      release: {
        sourceId: ORGANIZATION_MEMBERSHIP_SOURCE_ID,
        version: ORGANIZATION_MEMBERSHIP_RELEASE_VERSION,
      },
    };
  }
  const known = new Set(checked.map((member) => member.countryId));
  const added = [...UN_MEMBER_ISO3]
    .map((iso3) => iso3.toLowerCase())
    .filter((countryId) => !known.has(countryId));
  return {
    members: [
      ...checked,
      ...added.map((countryId) => ({
        countryId,
        joinYear: null,
        role: null,
        status: "current" as const,
        endYear: null,
      })),
    ],
    coverage: "complete",
    retrievedAt: `${JURISDICTION_STATUS_REVIEWED_AT}T00:00:00.000Z`,
    // The organization release holds only the hand-checked members.
    release: null,
  };
}

export type RecordedMembership = "member" | "not_a_member" | "not_recorded";

/**
 * What a missing membership row means for one country, by the organization's
 * stable database slug. Only a complete roster can say "not a member".
 */
export function membershipWithoutRow(
  organizationDatabaseSlug: string,
  iso3: string | null,
): RecordedMembership {
  const orgId = Object.keys(ORGANIZATION_DATABASE_SLUGS).find(
    (id) => ORGANIZATION_DATABASE_SLUGS[id] === organizationDatabaseSlug,
  );
  if (!orgId || !iso3) return "not_recorded";
  const roster = organizationRoster(orgId);
  if (roster.coverage !== "complete") return "not_recorded";
  return roster.members.some(
    (member) =>
      member.countryId === iso3.toLowerCase() && member.status === "current",
  )
    ? "member"
    : "not_a_member";
}
