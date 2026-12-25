import { getOrgMemberCountryFallback, ORG_TYPE_ORDER, ORGANIZATIONS, type Organization, type OrgType } from "@/lib/data/international-organizations";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { comparePublicLabels } from "@/lib/i18n/presentation";
import { readerName } from "@/lib/jurisdictions/reader-names";
import { organizationRoster, type OrganizationRoster } from "@/lib/organizations/roster";

/** What an organization is for, in the words of a reader. */
export const ORG_KIND: Record<OrgType, string> = {
  un: "United Nations",
  security: "Security alliances",
  regional: "Regional organizations",
  trade: "Economy and trade",
  cultural: "Language and culture",
};

export interface OrgMember {
  /** Lower-case ISO alpha-3. */
  id: string;
  name: string;
  slug: string;
  region: string;
  joinYear: number | null;
  role: string | null;
  /** "withdrawn": the membership has formally ended. */
  status: "current" | "withdrawn";
  endYear: number | null;
}

const placeOf = new Map(directory.rows.flatMap((row) => (row.iso3 ? [[row.iso3.toLowerCase(), { ...row, name: readerName(row.slug, row.name) }] as const] : [])));

export const countryName = (iso3: string | undefined): { name: string; slug: string } | null => (iso3 ? (placeOf.get(iso3) ?? null) : null);

export const NO_REGION = "Region not on record";

/** The roster with names and regions, in alphabetical order. Nobody on a roster is dropped for want of a region. */
export function rosterMembers(roster: OrganizationRoster, countries: readonly { id: string; region: string }[]): OrgMember[] {
  const regionOf = new Map(countries.map(({ id, region }) => [id, region]));
  return roster.members
    .map(({ countryId, joinYear, role, status, endYear }) => {
      const fallback = getOrgMemberCountryFallback(countryId);
      const place = placeOf.get(countryId) ?? fallback;
      return {
        id: countryId,
        name: place?.name ?? countryId.toUpperCase(),
        slug: place?.slug ?? "",
        region: regionOf.get(countryId) ?? fallback?.region ?? NO_REGION,
        joinYear,
        role,
        status,
        endYear,
      };
    })
    .sort((a, b) => comparePublicLabels(a.name, b.name));
}

/** Current members by region, the largest region first. */
export function membersByRegion(members: readonly OrgMember[]): [region: string, members: OrgMember[]][] {
  return [...Map.groupBy(members, ({ region }) => region)].sort(([a, x], [b, y]) => y.length - x.length || comparePublicLabels(a, b));
}

/** Every organization under its kind, for lists that lead to them. */
export const ORGANIZATIONS_BY_KIND: readonly { type: OrgType; label: string; organizations: readonly Organization[] }[] = [
  "un" as const,
  ...ORG_TYPE_ORDER.filter((type) => type !== "un"),
].map((type) => ({ type, label: ORG_KIND[type], organizations: ORGANIZATIONS.filter((organization) => organization.type === type) }));

export type OrgNoun = "members" | "members and observers";

/** The Francophonie's published total counts observers, so its list does. */
export const nounOf = (members: readonly Pick<OrgMember, "role" | "status">[]): OrgNoun =>
  members.some(({ role, status }) => role === "observer" && status === "current") ? "members and observers" : "members";

export interface OrganizationLine {
  slug: string;
  name: string;
  fullName: string;
  kind: string;
  foundedYear: number;
  memberCount: number;
  /** What the organization's total counts, where that is more than members. */
  noun: OrgNoun;
  complete: boolean;
  /** ISO alpha-3 in capitals, with what the record says: "Since 1995". */
  members: Record<string, string>;
}

/** "Founding member, since 1945". "Observer". Empty when the record has neither. */
export function membershipNote({ joinYear, role, status, endYear }: Pick<OrgMember, "joinYear" | "role" | "status" | "endYear">): string {
  const years = status === "withdrawn" ? `${joinYear ?? "Start not on record"}–${endYear ?? "end not on record"}` : joinYear ? `since ${joinYear}` : "";
  const words = role === "founding" ? "Founding member" : role === "permanent" ? "Permanent member" : role === "observer" ? "Observer" : "";
  const note = [status === "withdrawn" ? "Withdrawn" : words, years].filter(Boolean).join(", ");
  return note.charAt(0).toUpperCase() + note.slice(1);
}

export function organizationLines(): OrganizationLine[] {
  return ORGANIZATIONS.map((organization) => {
    const { members, coverage, memberCount } = organizationRoster(organization.id);
    return {
      slug: organization.slug,
      name: organization.name,
      fullName: organization.fullName,
      kind: ORG_KIND[organization.type],
      foundedYear: organization.foundedYear,
      memberCount,
      noun: nounOf(members),
      complete: coverage === "complete",
      members: Object.fromEntries(members.map((member) => [member.countryId.toUpperCase(), membershipNote(member)])),
    };
  });
}
