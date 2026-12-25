"use client";

import { X } from "lucide-react";
import { useState } from "react";

import { CountrySearchCombobox, type CountrySearchOption } from "@/components/CountrySearchCombobox";
import { DataValueState } from "@/components/DataValueState";
import { BarCell } from "@/components/charts/distribution";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { Toggle } from "@/components/editorial/Toggle";
import type { OrganizationLine } from "./organizations";

/** What the record can say about one country: only a complete list can say "not a member". */
function Membership({ line, iso3 }: { line: OrganizationLine; iso3: string }) {
  const note = line.members[iso3];
  if (note !== undefined) {
    const ended = note.startsWith("Withdrawn") || note === "Observer";
    return (
      <span className="org-membership">
        <b>{ended ? note.split(",")[0] : "Member"}</b>
        <span className="data-table__meta">{ended ? note.split(", ")[1] : note}</span>
      </span>
    );
  }
  return line.complete ? <>Not a member</> : <DataValueState status="unknown" label="Not recorded" reason="Civica has not checked every member of this organization." />;
}

const rank = (line: OrganizationLine, iso3: string) => (line.members[iso3] !== undefined ? 0 : line.complete ? 2 : 1);

/** Every organization, and what each is to one country a reader names. */
export function OrganizationDirectory({ lines }: { lines: readonly OrganizationLine[] }) {
  const [country, setCountry] = useState<CountrySearchOption | null>(null);
  const iso3 = country?.iso3?.toUpperCase() ?? null;
  const most = Math.max(...lines.map(({ memberCount }) => memberCount));
  const joined = iso3 ? lines.filter((line) => line.members[iso3] !== undefined && !line.members[iso3].startsWith("Withdrawn")).length : 0;
  const columns: Column<OrganizationLine>[] = [
    {
      id: "organization",
      label: "Organization",
      sortValue: ({ name }) => name,
      cell: ({ slug, name, fullName }) => (
        <>
          <a href={`/organizations/${slug}`}>{name}</a>
          <span className="data-table__meta">{fullName}</span>
        </>
      ),
    },
    ...(country && iso3
      ? [{ id: "country", label: country.name, sortValue: (line: OrganizationLine) => rank(line, iso3), cell: (line: OrganizationLine) => <Membership line={line} iso3={iso3} /> }]
      : []),
    { id: "members", label: "Members", sortValue: ({ memberCount }) => memberCount, cell: ({ memberCount }) => <BarCell value={memberCount} max={most}>{memberCount}</BarCell> },
    { id: "kind", label: "Kind", priority: 2, sortValue: ({ kind }) => kind, cell: ({ kind }) => kind },
    { id: "founded", label: "Founded", priority: 2, numeric: true, sortValue: ({ foundedYear }) => foundedYear, cell: ({ foundedYear }) => String(foundedYear) },
    {
      id: "listed",
      label: "Listed here",
      priority: 3,
      sortValue: ({ complete }) => (complete ? 0 : 1),
      cell: ({ complete, members, memberCount }) => (complete ? "Every member" : `${Object.values(members).filter((note) => !note.startsWith("Withdrawn")).length} of ${memberCount}`),
    },
  ];
  return (
    <>
      <div className="org-find">
        <CountrySearchCombobox placeholder="See one country’s memberships&hellip;" ariaLabel="See one country's memberships" onSelect={setCountry} />
        {country ? (
          <Toggle on onClick={() => setCountry(null)} aria-label={`Clear ${country.name}`}>
            {country.name} <X aria-hidden />
          </Toggle>
        ) : null}
        <p role="status">
          {country ? (iso3 ? `${country.name} is on record in ${joined} of these ${lines.length} organizations.` : `Civica has no country code for ${country.name}, so it cannot be matched to a list.`) : null}
        </p>
      </div>
      <DataTable
        key={iso3 ?? "all"}
        caption="International organizations by number of members"
        captionHidden
        columns={columns}
        rows={lines}
        rowKey={({ slug }) => slug}
        sort={iso3 ? { by: "country", direction: "ascending" } : { by: "members", direction: "descending" }}
      />
    </>
  );
}
