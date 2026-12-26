"use client";

import { useMemo, useState } from "react";

import { CountryFlag } from "@/components/CountryFlag";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { Filters, Select } from "@/components/editorial/Field";
import { EmptyState } from "@/components/editorial/Notice";
import { SearchField } from "@/components/editorial/SearchField";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { SourceText } from "@/components/editorial/SourceText";
import { Tag } from "@/components/editorial/Tag";
import { plain } from "@/lib/almanac/find";
import { writtenDate } from "@/lib/country/dates";
import type { EntryNameForm, LeaderEntry, LeaderEntryOffice } from "@/lib/leaders/directory";
import { comparePublicLabels, formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";

/** Every dot references one shared legend of the page's few retrievals. */
const SOURCE_SCOPE = "leaders";
const ALL = "all";
/** Rows drawn at first. Search and filters go through all of them. */
const PAGE_SIZE = 20;

export type LeaderListEntry = LeaderEntry & { iso2?: string };

const searchText = ({ personName, personNameForms = [], jurisdictionName, offices, otherwise = [] }: LeaderListEntry) =>
  plain([personName, jurisdictionName, ...otherwise, ...personNameForms.map(({ value }) => value), ...offices.flatMap(({ name, nameForms = [] }) => [name, ...nameForms.map(({ value }) => value)])].join(" "));

const ROLE: Record<LeaderEntryOffice["type"], string> = { head_of_state: "Head of state", head_of_government: "Head of government" };
const roleOf = (offices: readonly LeaderEntryOffice[]) => (offices.length > 1 ? "Head of state and of government" : ROLE[offices[0].type]);

/** The same name as the publisher writes it in its own language, never translated by Civica. */
function NameForms({ forms = [] }: { forms?: readonly EntryNameForm[] }) {
  return forms.map(({ value, languageTag, languageLabel }) => (
    <span key={`${languageTag} ${value}`} className="data-table__meta">
      <SourceText languageTag={languageTag} label={` ${languageLabel}`}>
        {value}
      </SourceText>
    </span>
  ));
}

function Offices({ offices }: { offices: readonly LeaderEntryOffice[] }) {
  const names = [...new Map(offices.map((office) => [office.name, office])).values()];
  return (
    <>
      {names.map((office) => (
        <span key={office.name} className="leader-office">
          {office.name} {office.capacity ? <Tag>{office.capacity}</Tag> : null}
          <NameForms forms={office.nameForms} />
        </span>
      ))}
      <span className="data-table__meta">{roleOf(offices)}</span>
    </>
  );
}

const BY_FACTBOOK = "dated by the CIA World Factbook";

/** One date, or each office's own where they differ or one is missing. */
function Since({ since, offices }: { since: string; offices: readonly LeaderEntryOffice[] }) {
  const others = offices.filter(({ startDate }) => startDate !== since);
  return (
    <>
      {writtenDate(since)}
      {offices.some(({ startDate, byFactbook }) => startDate === since && byFactbook) ? <span className="data-table__meta">{BY_FACTBOOK}</span> : null}
      {others.map(({ type, startDate, byFactbook }) => (
        <span key={type} className="data-table__meta">
          {startDate ? `${ROLE[type]} since ${writtenDate(startDate)}${byFactbook ? `, ${BY_FACTBOOK}` : ""}` : `Start as ${ROLE[type].toLowerCase()} not on record`}
        </span>
      ))}
    </>
  );
}

/** The day of the record stands above the list where every record shares it, and in each row where they differ. */
const columnsFor = (oneReading: boolean): Column<LeaderListEntry>[] => [
  {
    id: "person",
    label: "Leader",
    sortValue: ({ personName }) => personName,
    cell: ({ personName, personNameForms, jurisdictionSlug, coLeadership, offices, otherwise = [] }) => (
      <>
        <a href={`/country/${jurisdictionSlug}#leaders`}>{personName}</a> {coLeadership ? <Tag>co-leadership</Tag> : null}{offices.some(({ disputed }) => disputed) ? <Tag>sources differ</Tag> : null}
        <NameForms forms={personNameForms} />
        {otherwise.map((words) => <span key={words} className="data-table__meta">{words}</span>)}
      </>
    ),
  },
  {
    id: "country",
    label: "Country or area",
    sortValue: ({ jurisdictionName }) => jurisdictionName,
    cell: ({ jurisdictionName, jurisdictionSlug, iso2 }) => (
      <span className="nowrap-flag">
        <CountryFlag iso2={iso2 ?? null} size={20} decorative /> <a href={`/country/${jurisdictionSlug}`}>{jurisdictionName}</a>
      </span>
    ),
  },
  { id: "office", label: "Office", sortValue: ({ offices }) => offices[0].name, cell: ({ offices }) => <Offices offices={offices} /> },
  { id: "since", label: "In office since", sortValue: ({ since }) => since ?? null, cell: ({ since, offices }) => (since ? <Since since={since} offices={offices} /> : null) },
  {
    id: "record",
    label: "Record",
    sortValue: ({ sourceRetrievedAt }) => sourceRetrievedAt,
    cell: ({ sourceId, sourceUrl, sourceRetrievedAt, personId }) => (
      <>
        {/* On two lines the links would stand too close to touch. */}
        <span className="nowrap">
          <a href={sourceUrl}>{sourceId === "wikidata" ? "Wikidata" : "CIA World Factbook"}</a> <SourceDot source={sourceId} retrievedAt={sourceRetrievedAt} legendScope={SOURCE_SCOPE} />{" "}
          {/* The citation is of the record, under the record's own name. */}
          {sourceId === "wikidata" ? <a href={`/api/citations/person/${personId}`}>cite</a> : null}
        </span>
        {oneReading || sourceId !== "wikidata" ? null : <span className="data-table__meta">read {formatPublicDate(sourceRetrievedAt, "long")}</span>}
      </>
    ),
  },
];

const ROLES = [
  { value: ALL, label: "Everyone" },
  { value: "head_of_state", label: "Heads of state" },
  { value: "head_of_government", label: "Heads of government" },
];

/** Everybody on record, once for each country they lead, to search in any alphabet, narrow, and sort. */
export function WorldLeadersDirectoryClient({ entries }: { entries: readonly LeaderListEntry[] }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState(ALL);
  const [continent, setContinent] = useState(ALL);
  const texts = useMemo(() => new Map(entries.map((entry) => [entry.key, searchText(entry)])), [entries]);
  const continents = useMemo(() => [...new Set(entries.flatMap((entry) => entry.continent ?? []))].sort(comparePublicLabels), [entries]);
  const columns = useMemo(() => columnsFor(new Set(entries.flatMap(({ sourceId, sourceRetrievedAt }) => (sourceId === "wikidata" ? [sourceRetrievedAt.slice(0, 10)] : []))).size === 1), [entries]);
  const shown = useMemo(() => {
    const words = plain(query.trim()).split(/\s+/);
    return entries.filter(
      (entry) =>
        (role === ALL || entry.offices.some(({ type }) => type === role)) &&
        (continent === ALL || entry.continent === continent) &&
        words.every((word) => texts.get(entry.key)!.includes(word)),
    );
  }, [entries, texts, query, role, continent]);

  return (
    <>
      <Filters label="Filter leaders">
        <SearchField label="Search leaders, countries, or offices" placeholder="Search leaders, countries, or offices…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Select label="Region" value={continent} options={[{ value: ALL, label: "All regions" }, ...continents.map((name) => ({ value: name, label: name }))]} onValueChange={setContinent} />
        <SegmentedControl ariaLabel="Role" value={role} options={ROLES} onChange={setRole} />
      </Filters>
      <p className="politics-count" role="status">
        Showing {formatPublicNumber(shown.length)} of {formatPublicNumber(entries.length)} entries
      </p>
      {shown.length > 0 ? (
        <>
          <SourceDotLegend scope={SOURCE_SCOPE} dots={entries.map(({ sourceId, sourceRetrievedAt }) => ({ source: sourceId, retrievedAt: sourceRetrievedAt }))} />
          <DataTable
            key={`${query} ${role} ${continent}`}
            caption="Heads of state and heads of government on record"
            captionHidden
            columns={columns}
            rows={shown}
            rowKey={({ key }) => key}
            sort={{ by: "country", direction: "ascending" }}
            narrow="stack"
            limit={{ rows: PAGE_SIZE, noun: "entries" }}
          />
        </>
      ) : (
        <EmptyState title="No leader on record matches.">
          <p>Try fewer letters or all regions. A name that is missing here may be missing from the record, not from office.</p>
        </EmptyState>
      )}
    </>
  );
}
