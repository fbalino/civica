import Link from "next/link";
import type { OrgGroup } from "./organizations";

export interface OrganizationsNavProps {
  groups: OrgGroup[];
  /** Currently selected org slug (for the highlighted "on" row). */
  selectedSlug: string | null;
}

/**
 * Standalone /organizations picker (Option B, Phase 2). Categorized list of
 * international organizations; each row links to /organizations/<slug>.
 * Replaces the shell's ShellOrgRail left rail — no shell mode toggle, no
 * ShellContext. Layout lives in organizations.css under `.org-standalone`.
 */
export function OrganizationsNav({
  groups,
  selectedSlug,
}: OrganizationsNavProps) {
  return (
    <nav
      className="org-standalone-nav"
      aria-label="International organizations"
    >
      {groups.map((g) => (
        <div key={g.type} className="type-group">
          <div className="type-label">
            {g.label}
          </div>
          {g.organizations.map((o) => (
            <Link
              key={o.id}
              href={`/organizations/${o.slug}`}
              className={`org-row${selectedSlug === o.slug ? " on" : ""}`}
              aria-current={selectedSlug === o.slug ? "page" : undefined}
            >
              <i className="mark" style={{ background: g.color }} />
              <span className="nm">{o.name}</span>
              <span className="count">{o.memberCount}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
