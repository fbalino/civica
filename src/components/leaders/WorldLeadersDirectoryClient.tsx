"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { DataTable, type Column } from "@/components/editorial/DataTable";
import { SearchField } from "@/components/editorial/SearchField";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { SourceText } from "@/components/editorial/SourceText";
import type {
  LeaderListRow,
  LeaderNameForm,
} from "@/lib/leaders/directory";
import {
  comparePublicLabels,
  formatPublicDate,
} from "@/lib/i18n/presentation";
import { Tag } from "@/components/editorial/Tag";
import { EmptyState } from "@/components/editorial/Notice";
import { Select, Filters } from "@/components/editorial/Field";

/** Every dot references one shared legend of the page's few retrievals. */
const SOURCE_SCOPE = "leaders";

function nameFormLabel(form: LeaderNameForm): string {
  const role =
    form.nameRole === "native"
      ? "Name in native language"
      : form.nameRole === "official"
        ? "Official source form"
        : "Source form";
  return `${role} · ${form.languageLabel} · not translated`;
}

function NameFormLines({
  forms,
  omitValue,
}: {
  forms?: LeaderNameForm[];
  /** Skip forms byte-identical to the already-displayed English name. */
  omitValue?: string;
}) {
  const distinct = (forms ?? []).filter((form) => form.value !== omitValue);
  if (distinct.length === 0) return null;
  return (
    <div className="source-forms">
      {distinct.map((form) => (
        <SourceText
          key={`${form.nameRole}-${form.languageTag}-${form.value}`}
          languageTag={form.languageTag}
          label={nameFormLabel(form)}
        >
          {form.value}
        </SourceText>
      ))}
    </div>
  );
}

function roleLabel(role: LeaderListRow["officeType"]) {
  return role === "head_of_state" ? "Head of state" : "Head of government";
}

function formatDate(value: string | null) {
  if (!value) return null;
  return formatPublicDate(value, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function WorldLeadersDirectoryClient({
  rows,
}: {
  rows: LeaderListRow[];
}) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<"all" | LeaderListRow["officeType"]>(
    "all",
  );
  const [continent, setContinent] = useState("all");
  const continents = useMemo(
    () =>
      [...new Set(rows.map((row) => row.continent).filter(Boolean) as string[])]
        .sort(comparePublicLabels),
    [rows],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("en");
    return rows.filter((row) => {
      if (role !== "all" && row.officeType !== role) return false;
      if (continent !== "all" && row.continent !== continent) return false;
      if (!needle) return true;
      return [
        row.personName,
        row.jurisdictionName,
        row.officeName,
        ...(row.personNameForms ?? []).map((form) => form.value),
      ].some((value) => value.toLocaleLowerCase("en").includes(needle));
    });
  }, [continent, query, role, rows]);

  const columns: Column<LeaderListRow>[] = [
    {
      id: "person",
      label: "Officeholder",
      sortValue: (row) => row.personName,
      cell: (row) => (
        <div>
          <Link href={`/country/${row.jurisdictionSlug}/civica-data#leaders`}>
            {row.personName}
          </Link>
          <NameFormLines forms={row.personNameForms} omitValue={row.personName} />
          <div className="tags">
            {row.leadershipCapacity !== "source_not_specified" ? (
              <Tag>{row.leadershipCapacity}</Tag>
            ) : null}
            {row.coLeadership ? <Tag>co-leadership</Tag> : null}
            {row.dualOffice ? <Tag>dual office</Tag> : null}
          </div>
        </div>
      ),
    },
    {
      id: "country",
      label: "Country or area",
      sortValue: (row) => row.jurisdictionName,
      cell: (row) => (
        <Link href={`/country/${row.jurisdictionSlug}`}>
          {row.jurisdictionName}
        </Link>
      ),
    },
    {
      id: "office",
      label: "Office",
      sortValue: (row) => roleLabel(row.officeType),
      cell: (row) => (
        <>
          <span>{row.officeName}</span>
          <span className="data-table__meta">{roleLabel(row.officeType)}</span>
          <NameFormLines forms={row.officeNameForms} omitValue={row.officeName} />
        </>
      ),
    },
    {
      id: "start",
      label: "Current term from",
      sortValue: (row) => row.startDate,
      cell: (row) => formatDate(row.startDate),
    },
    {
      id: "source",
      label: "Evidence",
      sortValue: (row) => row.sourceRetrievedAt,
      cell: (row) => (
        <span>
          <SourceDot
            source={row.sourceId}
            retrievedAt={row.sourceRetrievedAt}
            legendScope={SOURCE_SCOPE}
          />{" "}
          <a href={row.sourceUrl} target="_blank" rel="noreferrer noopener">
            Wikidata
          </a>
          <span className="data-table__meta">
            Retrieved {formatDate(row.sourceRetrievedAt)}
          </span>
          <a
            href={`/api/citations/person/${row.personId}`}
            target="_blank"
            rel="noreferrer"
          >
            Stable record
          </a>
        </span>
      ),
    },
  ];

  return (
    <>
      <Filters label="Filter officeholders">
        <SearchField
          label="Search leaders, countries, or offices"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search leaders, countries, or offices…"
        />
          <Select label="Role"
              value={role}
              onChange={(event) =>
                setRole(
                  event.target.value as
                    | "all"
                    | LeaderListRow["officeType"],
                )
              }
            >
              <option value="all">All principal roles</option>
              <option value="head_of_state">Head of state</option>
              <option value="head_of_government">Head of government</option>
            </Select>
          <Select label="Region"
              value={continent}
              onChange={(event) => setContinent(event.target.value)}
            >
              <option value="all">All regions</option>
              {continents.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
        </Filters>
      <p className="editorial-meta" role="status" aria-live="polite">
        Showing {filtered.length.toLocaleString("en")} of{" "}
        {rows.length.toLocaleString("en")} verified current office records.
      </p>
      {filtered.length ? (
        <>
          <SourceDotLegend
            scope={SOURCE_SCOPE}
            dots={rows.map((row) => ({
              source: row.sourceId,
              retrievedAt: row.sourceRetrievedAt,
            }))}
          />
          <DataTable
            caption="Verified current heads of state and heads of government"
            columns={columns}
            rows={filtered}
            rowKey={(row) => row.termId}
            sort={{ by: "country", direction: "ascending" }}
            narrow="stack"
          />
        </>
      ) : (
        <EmptyState title="No verified current office record matches these filters." />
      )}
    </>
  );
}
