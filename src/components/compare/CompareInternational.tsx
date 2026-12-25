import { absenceFromRoster, countryMemberships } from "@/lib/organizations/roster";
import { CompareColumnHeader } from "./CompareColumnHeader";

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
  countries: Array<{
    jurisdiction: {
      id: string;
      slug: string;
      name: string;
      iso2: string | null;
      iso3: string | null;
    };
    seriesColor: string;
  }>;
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
  for (const { jurisdiction } of countries) {
    for (const entry of countryMemberships(jurisdiction.iso3)) {
      const { organization, organizationSlug, member, source } = entry;
      orgRow(
        organizationSlug,
        organization.name,
        organization.type,
      ).byCountry.set(jurisdiction.id, {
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

  // Group orgs by type in canonical order
  const byType = new Map<string, OrgRow[]>(
    ORG_TYPE_ORDER.map((type) => [type, []]),
  );
  for (const org of orgIndex.values()) {
    (byType.get(org.type) ?? byType.get("other")!).push(org);
  }
  for (const bucket of byType.values()) {
    bucket.sort((a, b) => a.name.localeCompare(b.name));
  }

  const colCount = countries.length;

  if (orgIndex.size === 0) {
    return (
      <div className="compare-international-empty">
        International membership data not available for the selected countries.
      </div>
    );
  }

  return (
    <div className="compare-international">
      <div
        className="compare-intl-grid"
        style={{ "--compare-countries": colCount } as React.CSSProperties}
      >
        <div className="compare-intl-cell compare-intl-headcell compare-intl-corner" />
        {countries.map((c) => (
          <div
            key={c.jurisdiction.slug}
            className="compare-intl-cell compare-intl-headcell"
          >
            <CompareColumnHeader
              slug={c.jurisdiction.slug}
              name={c.jurisdiction.name}
              iso2={c.jurisdiction.iso2}
              seriesColor={c.seriesColor}
            />
          </div>
        ))}

        {ORG_TYPE_ORDER.map((type) => {
          const orgs = byType.get(type) ?? [];
          if (orgs.length === 0) return null;
          return [
            <div
              key={`label-${type}`}
              className="compare-intl-cell compare-intl-section-label"
            >
              {ORG_TYPE_LABELS[type] ?? type}
            </div>,
            ...orgs.flatMap((org) => {
              const shared = countries.every(
                (c) =>
                  org.byCountry.get(c.jurisdiction.id)?.status === "current",
              );
              const rowCells: React.ReactNode[] = [
                <div
                  key={`${org.slug}-name`}
                  className="compare-intl-cell compare-intl-orgname"
                  style={{
                    background: shared
                      ? "color-mix(in oklab, var(--color-accent) 8%, var(--color-surface-primary))"
                      : "var(--color-surface-primary)",
                  }}
                >
                  <div className="compare-intl-org-primary">{org.name}</div>
                  {shared && (
                    <div className="compare-intl-shared-tag">Shared</div>
                  )}
                </div>,
              ];
              for (const c of countries) {
                const m = org.byCountry.get(c.jurisdiction.id);
                rowCells.push(
                  <div
                    key={`${org.slug}-${c.jurisdiction.slug}`}
                    className="compare-intl-cell"
                    style={{
                      background: shared
                        ? "color-mix(in oklab, var(--color-accent) 8%, var(--color-surface-primary))"
                        : "var(--color-surface-primary)",
                    }}
                  >
                    {m ? (
                      <span className="compare-intl-member">
                        {statusLabel(m)}
                        {m.joinYear
                          ? ` · ${m.joinYear}${m.endYear ? `–${m.endYear}` : ""}`
                          : ""}
                        {m.disputed ? " · disputed" : ""}
                        {m.sourceUrl && (
                          <>
                            {" · "}
                            <a
                              href={m.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              title={m.vintage ?? undefined}
                            >
                              Source
                            </a>
                          </>
                        )}
                      </span>
                    ) : (
                      <span className="compare-intl-nonmember">
                        {
                          ABSENCE_LABEL[
                            absenceFromRoster(org.slug, c.jurisdiction.iso3)
                          ]
                        }
                      </span>
                    )}
                  </div>,
                );
              }
              return rowCells;
            }),
          ];
        })}
      </div>
    </div>
  );
}
