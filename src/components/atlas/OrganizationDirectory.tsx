"use client";

import { X } from "lucide-react";
import { useState } from "react";

import { CountrySearchCombobox, type CountrySearchOption } from "@/components/CountrySearchCombobox";
import { DataValueState } from "@/components/DataValueState";
import { ChartArrival } from "@/components/charts";
import { BarCell } from "@/components/charts/distribution";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { Toggle } from "@/components/editorial/Toggle";
import type { OrganizationLine } from "./organizations";

const NOT_RECORDED = <DataValueState status="not_observed" label="Not recorded" />;

/** What the record can say about one country: only a complete list can say "not a member". */
function Membership({ line, iso3 }: { line: OrganizationLine; iso3: string }) {
  const note = line.members[iso3];
  if (note !== undefined) {
    const ended = note.startsWith("Withdrawn") || note.startsWith("Observer");
    return (
      <span className="org-membership">
        <b>{ended ? note.split(",")[0] : "Member"}</b>
        <span className="data-table__meta">{ended ? note.split(", ")[1] : note}</span>
      </span>
    );
  }
  return line.complete ? <>Not a member</> : NOT_RECORDED;
}

const rank = (line: OrganizationLine, iso3: string) => (line.members[iso3] !== undefined ? 0 : line.complete ? 2 : 1);

/** What the lists say of one country, with what they cannot say counted apart. */
export function membershipSummary(country: string, iso3: string | null, lines: readonly OrganizationLine[]): string {
  if (!iso3) return `These lists are kept by state, so they do not say what ${country} belongs to.`;
  const kinds = lines.map((line) => {
    const note = line.members[iso3];
    if (note === undefined) return line.complete ? "no" : "unknown";
    return note.startsWith("Withdrawn") ? "former" : note.startsWith("Observer") ? "observer" : "member";
  });
  const count = (kind: (typeof kinds)[number]) => kinds.filter((each) => each === kind).length;
  return [
    `${country}: on record as a member of ${count("member")} of these ${lines.length} organizations`,
    count("observer") > 0 ? `observer in ${count("observer")}` : null,
    count("former") > 0 ? `former member of ${count("former")}` : null,
    `not a member of ${count("no")}`,
    `not recorded for ${count("unknown")}`,
  ].filter(Boolean).join(", ") + ".";
}

/** Every organization, and what each is to one country a reader names. */
export function OrganizationDirectory({ lines }: { lines: readonly OrganizationLine[] }) {
  const [country, setCountry] = useState<CountrySearchOption | null>(null);
  const iso3 = country?.iso3?.toUpperCase() ?? null;
  const most = Math.max(...lines.map(({ memberCount }) => memberCount));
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
    {
      id: "members",
      label: "Members",
      sortValue: ({ memberCount }) => memberCount,
      cell: ({ memberCount, noun }) => (
        <BarCell value={memberCount} max={most}>
          {memberCount} {noun === "members" ? null : <small>{noun}</small>}
        </BarCell>
      ),
    },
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
          {country ? membershipSummary(country.name, iso3, lines) : null}
        </p>
      </div>
      <ChartArrival onLoad>
        <DataTable
          key={iso3 ?? "all"}
          caption="International organizations by number of members"
          captionHidden
          columns={columns}
          rows={lines}
          rowKey={({ slug }) => slug}
          sort={iso3 ? { by: "country", direction: "ascending" } : { by: "members", direction: "descending" }}
        />
      </ChartArrival>
    </>
  );
}
