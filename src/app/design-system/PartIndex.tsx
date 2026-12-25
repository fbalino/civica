"use client";

import Link from "next/link";
import { useState } from "react";

import { EmptyState } from "@/components/editorial/Notice";
import { SearchField } from "@/components/editorial/SearchField";

export interface IndexGroup {
  id: string;
  title: string;
  parts: readonly { name: string; purpose: string }[];
}

/** Every part by name, with what it is for. Whole without scripts. */
export function PartIndex({ groups }: { groups: readonly IndexGroup[] }) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = groups
    .map((group) => ({ ...group, parts: group.parts.filter(({ name, purpose }) => words.every((word) => `${name} ${purpose} ${group.title}`.toLowerCase().includes(word))) }))
    .filter(({ parts }) => parts.length > 0);
  const count = found.reduce((sum, { parts }) => sum + parts.length, 0);

  return (
    <>
      <div className="ds-find">
        <SearchField label="Find a part" placeholder="Find a part: table, map, missing value" value={query} onChange={(event) => setQuery(event.target.value)} />
        <p role="status">{words.length > 0 ? `${count} ${count === 1 ? "part" : "parts"}` : ""}</p>
      </div>
      {found.map(({ id, title, parts }) => (
        <section className="ds-family" key={id} aria-labelledby={`parts-${id}`}>
          <h3 id={`parts-${id}`}>
            <Link className="link-plain" href={`/design-system/${id}`}>
              {title}
            </Link>
          </h3>
          <ul className="ds-parts">
            {parts.map(({ name, purpose }) => (
              <li key={name}>
                <Link href={`/design-system/${id}#${name}`}>{name}</Link>
                <span>{purpose}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {found.length === 0 ? <EmptyState title="Nothing here has those words.">If the site needs it, it is added here first.</EmptyState> : null}
    </>
  );
}
