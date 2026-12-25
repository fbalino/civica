import Link from "next/link";

import { CATALOGUE } from "./catalogue";

/** Every page of the design system, at the foot of each. `at` is the one being read. */
export function GroupLinks({ at }: { at: string }) {
  const pages = [{ id: "", title: "Everything" }, { id: "tokens", title: "Colour, type, and space" }, ...CATALOGUE.groups];
  return (
    <nav className="ds-pages" aria-label="Design system">
      <ul>
        {pages.map(({ id, title }) => (
          <li key={id}>
            <Link className="link-plain" href={id ? `/design-system/${id}` : "/design-system"} aria-current={id === at ? "page" : undefined}>
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
