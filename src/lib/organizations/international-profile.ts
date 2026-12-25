import jurisdictionDirectory from "@/lib/jurisdictions/directory.generated.json";
import { ORGANIZATION_MEMBERSHIP_RELEASE_VERSION } from "./membership-release";
import { coMembers, countryMemberships } from "./roster";

// The checked reference catalog names every country, by slug and by the
// lower-case ISO alpha-3 code the membership release uses.
const directoryBySlug = new Map(
  jurisdictionDirectory.rows.map((row) => [row.slug, row]),
);
const directoryById = new Map(
  jurisdictionDirectory.rows.flatMap((row) =>
    row.iso3 ? [[row.iso3.toLowerCase(), row] as const] : [],
  ),
);

/** Countries listed as sharing the most organizations with this one. */
const CO_MEMBER_LIMIT = 12;

/**
 * One country's organization memberships, from the checked rosters, and the
 * countries it shares most organizations with, by jurisdiction slug or
 * 3-letter code. Null for an unknown country.
 */
export function getInternationalProfile(slugOrCode: string) {
  const jurisdiction =
    directoryBySlug.get(slugOrCode) ??
    directoryById.get(slugOrCode.toLowerCase());
  if (!jurisdiction) return null;
  const countryId = jurisdiction.iso3?.toLowerCase() ?? slugOrCode;

  const memberships = countryMemberships(countryId)
    .map(({ organization: org, member, coverage, source }) => ({
      orgId: org.id,
      orgSlug: org.slug,
      orgName: org.name,
      orgFullName: org.fullName,
      type: org.type,
      joinYear: member.joinYear,
      role: member.role,
      // ATL-012: status/endYear distinguish current from historical
      // (withdrawn) memberships.
      status: member.status,
      endYear: member.endYear,
      provenance: {
        sourceId: source.release?.sourceId ?? null,
        sourceLabel: source.label,
        sourceUrl: source.url,
        retrievedAt: source.retrievedAt,
        upstreamVintage: source.vintage,
        license: source.license,
        coverage,
      },
    }))
    .sort((a, b) => (a.joinYear ?? 0) - (b.joinYear ?? 0));

  const sharing = coMembers(countryId)
    .slice(0, CO_MEMBER_LIMIT)
    .flatMap(({ countryId: id, sharedCount }) => {
      const member = directoryById.get(id);
      return member
        ? [{ id, name: member.name, slug: member.slug, sharedCount }]
        : [];
    });

  return {
    country: jurisdiction.name,
    countryId,
    release: ORGANIZATION_MEMBERSHIP_RELEASE_VERSION,
    memberships,
    coMembers: sharing,
  };
}
