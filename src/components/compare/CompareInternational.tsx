import { absenceFromRoster, countryMemberships } from "@/lib/organizations/roster";
import { EmptyState } from "@/components/editorial/Notice";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { joinWords } from "@/lib/charts/words";
import type { ComparedPlace } from "@/lib/compare/compared";
import { compareColumns } from "./CompareColumnHeader";

const ABSENCE_LABEL: Record<ReturnType<typeof absenceFromRoster>, string> = {
  not_a_member: "Not a member",
  not_recorded: "Not recorded",
};

interface Membership {
  jurisdictionId: string;
  orgId: string;
  orgSlug: string;
  orgName: string;
  orgFullName: string | null;
  orgType: string;
  foundedYear: number | null;
  joinDate: string | Date | null;
  endDate: string | Date | null;
  role: string | null;
  status: string;
  disputed: boolean;
  sourceUrl: string | null;
  upstreamVintage: string | null;
}

export interface CompareInternationalProps {
  countries: readonly ComparedPlace[];
  memberships: Membership[];
}

const ORG_TYPE_LABELS: Record<string, string> = {
  un: "United Nations",
  security: "Security",
  regional: "Regional",
  trade: "Trade & Economic",
  cultural: "Cultural & Linguistic",
  other: "Other",
};

const ORG_TYPE_ORDER = [
  "un",
  "security",
  "regional",
  "trade",
  "cultural",
  "other",
];

/** What one cell states about one country in one organization. */
interface CellMembership {
  status: string;
  role: string | null;
  joinYear: number | null;
  endYear: number | null;
  disputed: boolean;
  sourceUrl: string | null;
  vintage: string | null;
}

interface OrgRow {
  slug: string;
  name: string;
  type: string;
  byCountry: Map<string, CellMembership>;
}

function statusLabel(m: CellMembership): string {
  if (m.status === "current") {
    return m.role === "observer" ? "Observer" : "Member";
  }
  return m.status.charAt(0).toUpperCase() + m.status.slice(1);
}

function joinYear(m: Membership): number | null {
  if (!m.joinDate) return null;
  const d = typeof m.joinDate === "string" ? new Date(m.joinDate) : m.joinDate;
  if (Number.isNaN(d.getTime())) return null;
  return d.getUTCFullYear();
}

function endYear(m: Membership): number | null {
  if (!m.endDate) return null;
  const d = typeof m.endDate === "string" ? new Date(m.endDate) : m.endDate;
  return Number.isNaN(d.getTime()) ? null : d.getUTCFullYear();
}

export function CompareInternational({
  countries,
  memberships,
}: CompareInternationalProps) {
  if (countries.length === 0) return null;

  const orgIndex = new Map<string, OrgRow>();
  const orgRow = (slug: string, name: string, type: string): OrgRow => {
    const row = orgIndex.get(slug) ?? { slug, name, type, byCountry: new Map() };
    orgIndex.set(slug, row);
    return row;
  };
  for (const m of memberships) {
    orgRow(m.orgSlug, m.orgName, m.orgType).byCountry.set(m.jurisdictionId, {
      status: m.status,
      role: m.role,
      joinYear: joinYear(m),
      endYear: endYear(m),
      disputed: m.disputed,
      sourceUrl: m.sourceUrl,
      vintage: m.upstreamVintage,
    });
  }
  // The checked rosters are newer and fuller than the stored rows: they carry
  // corrections and the whole UN list, so they win where both speak.
  for (const country of countries) {
    for (const entry of countryMemberships(country.iso3)) {
      const { organization, organizationSlug, member, source } = entry;
      orgRow(
        organizationSlug,
        organization.name,
        organization.type,
      ).byCountry.set(country.id, {
        status: member.status,
        role: member.role,
        joinYear: member.joinYear,
        endYear: member.endYear,
        disputed: false,
        sourceUrl: source.url,
        vintage: source.vintage,
      });
    }
  }

  if (orgIndex.size === 0) {
    return (
      <EmptyState title="International membership data not available for the selected countries." />
    );
  }

  const inOrder = [...orgIndex.values()].sort(
    (a, b) => placeOf(a.type) - placeOf(b.type) || a.name.localeCompare(b.name),
  );
  const shared = inOrder.filter((org) => isShared(org, countries));
  // A list Civica holds in part cannot say that a country is not a member, so it shows no difference.
  const isKnown = (org: OrgRow) => countries.every(({ id, iso3 }) => org.byCountry.has(id) || absenceFromRoster(org.slug, iso3) === "not_a_member");
  const parting = inOrder.filter((org) => !shared.includes(org) && isKnown(org));
  const unsettled = inOrder.filter((org) => !shared.includes(org) && !isKnown(org));
  const all = countries.length === 2 ? "Both" : `All ${countries.length === 3 ? "three" : countries.length}`;
  const table = (orgs: readonly OrgRow[], caption: string) => (
    <DataTable
      caption={caption}
      captionHidden
      narrow="columns"
      rows={orgs.map((org) => ({
        id: org.slug,
        label: (
          <>
            <span className="compare-org">{org.name}</span>
            <span className="compare-aside">{ORG_TYPE_LABELS[org.type] ?? ORG_TYPE_LABELS.other}</span>
          </>
        ),
        cells: countries.map(({ id, iso3 }) => <Cell key={id} m={org.byCountry.get(id)} absence={ABSENCE_LABEL[absenceFromRoster(org.slug, iso3)]} />),
      }))}
      rowKey={(row) => row.id}
      columns={compareColumns(countries, "Organization")}
    />
  );

  return (
    <>
      {parting.length > 0 ? table(parting, "Organizations where the countries differ") : null}
      {shared.length > 0 ? (
        <Disclosure summary={`${all} are current members`} meta={`${shared.length}`} open={parting.length === 0}>
          <p className="compare-shared">{joinWords(shared.map(({ name }) => name))}.</p>
          {table(shared, "Organizations that every compared country belongs to")}
        </Disclosure>
      ) : null}
      {unsettled.length > 0 ? (
        <Disclosure summary="Not enough on record to compare" meta={`${unsettled.length}`} open={parting.length + shared.length === 0}>
          <p className="compare-shared">
            The list of members that Civica holds is not complete for these. Where it says not recorded, the
            country may well be a member.
          </p>
          {table(unsettled, "Organizations whose list of members is not complete here")}
        </Disclosure>
      ) : null}
    </>
  );
}

const placeOf = (type: string) => {
  const at = ORG_TYPE_ORDER.indexOf(type);
  return at < 0 ? ORG_TYPE_ORDER.length : at;
};

/** Every country is a full member now: an observer beside a member is a difference. */
const isShared = (org: OrgRow, countries: readonly ComparedPlace[]) =>
  countries.every(({ id }) => {
    const m = org.byCountry.get(id);
    return m !== undefined && statusLabel(m) === "Member" && !m.disputed;
  });

function Cell({ m, absence }: { m: CellMembership | undefined; absence: string }) {
  if (!m) return <span className="compare-absent">{absence}</span>;
  return (
    <>
      {statusLabel(m)}
      {m.joinYear ? ` · ${m.joinYear}${m.endYear ? `–${m.endYear}` : ""}` : ""}
      {m.disputed ? " · disputed" : ""}
      {m.sourceUrl ? (
        <>
          {" · "}
          <a href={m.sourceUrl} target="_blank" rel="noreferrer" title={m.vintage ?? undefined}>
            Source
          </a>
        </>
      ) : null}
    </>
  );
}
