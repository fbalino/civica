"use client";

import { useMemo, useState } from "react";

import { BarCell } from "@/components/charts/distribution";
import { CountryFlag } from "@/components/CountryFlag";
import { DataValueState } from "@/components/DataValueState";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Checkbox, Filters, Select } from "@/components/editorial/Field";
import { EmptyState, Note } from "@/components/editorial/Notice";
import { SearchField } from "@/components/editorial/SearchField";
import { sourceLabel } from "@/lib/data/sources";
import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import { CIVICA_CALCULATION_LABEL } from "@/lib/provenance/publisher-attribution";
import { browserPartyRows, type BrowserPartyRow, type PartyBrowserModel } from "@/lib/parties/browser-model";

/** Every dot references one shared legend of the page's few sources. */
const SOURCE_SCOPE = "parties";
const ALL = "all";
/** Rows drawn at first: the full list is close to a thousand. */
const PAGE_SIZE = 25;

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en");

/**
 * Who published this party's seats, read from the record of the chamber and
 * never assumed: IPU Parline and Wikidata cover different chambers. A chamber
 * whose record names nobody says so.
 */
function CompositionSource({ party }: { party: BrowserPartyRow }) {
  const source = party.seatsSource;
  if (!source) return <DataValueState status="missing" label="Composition source not recorded" />;
  const retrieved = formatPublicDate(source.retrievedAt, "month");
  return (
    <>
      <a href={source.url}>{sourceLabel(source.id)}</a> <SourceDot source={source.id} retrievedAt={source.retrievedAt} legendScope={SOURCE_SCOPE} />
      <span className="data-table__meta">
        retrieved {retrieved}, {source.license}
      </span>
    </>
  );
}

const NOT_PLACED = <DataValueState status="not_observed" label="Not placed" reason="V-Party has no position Civica can match to this party." />;
const NOT_RECORDED = <DataValueState status="not_observed" label="Not recorded" />;

const COLUMNS: Column<BrowserPartyRow>[] = [
  {
    id: "party",
    label: "Party",
    sortValue: (party) => party.partyName,
    cell: (party) => (
      <>
        {party.partyName}
        <span className="data-table__meta">
          <CountryFlag iso2={party.country.iso2} size={16} decorative /> <a href={`/country/${party.country.slug}`}>{party.country.name}</a>, {party.chamber}
        </span>
      </>
    ),
  },
  { id: "seats", label: "Seats", numeric: true, sortValue: (party) => party.seatCount, cell: (party) => formatPublicNumber(party.seatCount) },
  {
    id: "share",
    label: "Share of the chamber",
    meta: CIVICA_CALCULATION_LABEL,
    sortValue: (party) => party.seatShare,
    cell: (party) =>
      party.seatShare === null ? null : (
        <BarCell value={party.seatShare} max={1}>
          {(party.seatShare * 100).toFixed(1)}%
        </BarCell>
      ),
  },
  {
    id: "economic",
    priority: 2,
    label: "Economic position",
    meta: "V-Party, −4 left to 4 right",
    numeric: true,
    sortValue: (party) => party.position?.economicLR ?? null,
    cell: (party) =>
      party.position ? (
        <>
          {party.position.economicLR.toFixed(2).replace("-", "−")}
          <span className="data-table__meta">{`coded ${party.position.codedYear}`}</span>
        </>
      ) : (
        NOT_PLACED
      ),
  },
  {
    id: "anti-pluralism",
    priority: 2,
    label: "Anti-pluralism",
    meta: "V-Party, 0 to 1",
    numeric: true,
    sortValue: (party) => party.position?.antiPlural ?? null,
    cell: (party) => party.position?.antiPlural.toFixed(2) ?? NOT_PLACED,
  },
  {
    id: "government",
    priority: 3,
    label: "In government",
    sortValue: (party) => (party.coalitionStatus === "in_government" ? 1 : null),
    cell: (party) => (party.coalitionStatus === "in_government" ? "Yes" : NOT_RECORDED),
  },
  { id: "source", priority: 2, label: "Source of the seats", cell: (party) => <CompositionSource party={party} /> },
];

/** Every party with a seat, to search, narrow, and sort. */
export function PartyExplorer({ model }: { model: PartyBrowserModel }) {
  const { countries, facets, withheldChambers } = model;
  const parties = useMemo(() => browserPartyRows(model), [model]);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState(ALL);
  const [country, setCountry] = useState(ALL);
  const [placed, setPlaced] = useState(false);
  const [governing, setGoverning] = useState(false);

  const regions = useMemo(() => [...new Set(countries.flatMap(({ region: name }) => name ?? []))].sort(), [countries]);
  const inRegion = countries.filter(({ region: name }) => region === ALL || name === region);
  const shown = useMemo(() => {
    const words = plain(query.trim()).split(/\s+/);
    return parties.filter((party) => {
      if (region !== ALL && party.country.region !== region) return false;
      if (country !== ALL && party.country.slug !== country) return false;
      if (placed && !party.position) return false;
      if (governing && party.coalitionStatus !== "in_government") return false;
      const text = plain(`${party.partyName} ${party.country.name} ${party.chamber}`);
      return words.every((word) => text.includes(word));
    });
  }, [parties, query, region, country, placed, governing]);

  return (
    <>
      <Filters label="Filter parties">
        <SearchField label="Search parties, countries, or chambers" placeholder="Search parties, countries, or chambers…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Select
          label="Region"
          value={region}
          options={[{ value: ALL, label: "All regions" }, ...regions.map((name) => ({ value: name, label: name }))]}
          onValueChange={(next) => {
            setRegion(next);
            if (next !== ALL && countries.find(({ slug }) => slug === country)?.region !== next) setCountry(ALL);
          }}
        />
        <Select label="Country" value={country} options={[{ value: ALL, label: "All countries" }, ...inRegion.map(({ slug, name }) => ({ value: slug, label: name }))]} onValueChange={setCountry} />
        <Checkbox label="Placed by V-Party" checked={placed} onChange={(event) => setPlaced(event.target.checked)} />
        <Checkbox label="Recorded in government" checked={governing} onChange={(event) => setGoverning(event.target.checked)} />
      </Filters>
      <p className="politics-count" role="status">
        Showing {formatPublicNumber(shown.length)} of {formatPublicNumber(parties.length)} parties. A party in two chambers is listed once for each.
      </p>
      {shown.length > 0 ? (
        <>
          <SourceDotLegend scope={SOURCE_SCOPE} dots={model.sources.map(({ id, retrievedAt }) => ({ source: id, retrievedAt }))} />
          <DataTable
            key={`${query} ${region} ${country} ${placed} ${governing}`}
            caption="Parties holding seats in a national chamber"
            captionHidden
            columns={COLUMNS}
            rows={shown}
            rowKey={(party) => party.id}
            sort={{ by: "seats", direction: "descending" }}
            limit={{ rows: PAGE_SIZE, noun: "parties" }}
          />
        </>
      ) : (
        <EmptyState title="No party matches.">
          <p>Try fewer letters, another region, or all countries.</p>
        </EmptyState>
      )}
      <div className="politics-notes">
        <Note>
          <p>
            A governing party is recorded in {formatPublicNumber(facets.chambersWithGovernment)} of {formatPublicNumber(facets.chambers)} chambers.
            Elsewhere the role is not on record, which does not mean opposition.
          </p>
        </Note>
        <WithheldChambers chambers={withheldChambers} />
      </div>
    </>
  );
}

/** Chambers left out of every count, dot, and share above, with the reason. */
function WithheldChambers({ chambers }: { chambers: PartyBrowserModel["withheldChambers"] }) {
  if (chambers.length === 0) return null;
  return (
    <Disclosure
      look="line"
      summary={
        <>
          {formatPublicNumber(chambers.length)} {chambers.length === 1 ? "chamber is" : "chambers are"} left out because the source&rsquo;s party counts cannot be its current
          membership
        </>
      }
    >
      <ul className="withheld-chambers">
        {chambers.map((entry) => (
          <li key={entry.id}>
            <strong>
              {entry.country}, {entry.chamber}.
            </strong>{" "}
            {entry.reason} Source: {entry.sourceId ? sourceLabel(entry.sourceId) : "not recorded"}.
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}
