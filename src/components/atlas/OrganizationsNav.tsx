import Link from "next/link";

import { ORGANIZATIONS_BY_KIND } from "./organizations";

/** Every organization under its kind: the card behind "Other organizations". */
export function OrganizationsNav({ selected }: { selected: string }) {
  return (
    <nav className="org-list" aria-label="International organizations">
      {ORGANIZATIONS_BY_KIND.map(({ type, label, organizations }) => (
        <div key={type}>
          <h2>{label}</h2>
          <ul>
            {organizations.map(({ slug, name }) => (
              <li key={slug}>
                <Link href={`/organizations/${slug}`} prefetch={false} aria-current={slug === selected ? "page" : undefined}>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
