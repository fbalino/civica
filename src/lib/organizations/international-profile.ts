import {
  getCoMembers,
  getMembershipsForCountry,
  ORGANIZATIONS,
} from "@/lib/data/international-organizations";
import jurisdictionDirectory from "@/lib/jurisdictions/directory.generated.json";
import {
  ORGANIZATION_MEMBERSHIP_RELEASE_VERSION,
  releaseOrganizationMembership,
} from "./membership-release";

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

const orgById = new Map(ORGANIZATIONS.map((org) => [org.id, org]));

/** Countries listed as sharing the most organizations with this one. */
const CO_MEMBER_LIMIT = 12;

/**
 * One country's released organization memberships and the countries it shares
 * most organizations with, by jurisdiction slug or 3-letter code. Null for an
 * unknown country.
 */
export function getInternationalProfile(slugOrCode: string) {
  const jurisdiction =
    directoryBySlug.get(slugOrCode) ??
    directoryById.get(slugOrCode.toLowerCase());
  if (!jurisdiction) return null;
  const countryId = jurisdiction.iso3?.toLowerCase() ?? slugOrCode;

  const memberships = getMembershipsForCountry(countryId)
    .flatMap((membership) => {
      const org = orgById.get(membership.orgId);
      if (!org) return [];
      const released = releaseOrganizationMembership(membership);
      return [
        {
          orgId: org.id,
          orgSlug: org.slug,
          orgName: org.name,
          orgFullName: org.fullName,
          type: org.type,
          joinYear: released.joinYear,
          role: membership.role ?? null,
          // ATL-012 — status/endYear distinguish current from historical
          // (withdrawn) memberships; omitted status means current.
          status: released.status,
          endYear: released.endYear,
          provenance: {
            sourceId: released.sourceId,
            sourceLabel: released.source.label,
            sourceUrl: released.source.url,
            retrievedAt: released.retrievedAt,
            upstreamVintage: released.upstreamVintage,
            license: released.source.license,
            coverage: released.source.coverage,
          },
        },
      ];
    })
    .sort((a, b) => (a.joinYear ?? 0) - (b.joinYear ?? 0));

  const coMembers = getCoMembers(countryId)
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
    coMembers,
  };
}
