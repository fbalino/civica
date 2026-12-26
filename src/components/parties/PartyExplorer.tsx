"use client";

import { useMemo, useState, type ReactNode } from "react";

import { ChartArrival } from "@/components/charts";
import { BarCell, exclusionText } from "@/components/charts/distribution";
import { CountryFlag } from "@/components/CountryFlag";
import { DataValueState } from "@/components/DataValueState";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Checkbox, Filters, Select } from "@/components/editorial/Field";
import { EmptyState, Note } from "@/components/editorial/Notice";
import { SearchField } from "@/components/editorial/SearchField";
import { plain } from "@/lib/almanac/find";
import { formatChartValue } from "@/lib/charts/format";
import { sourceLabel } from "@/lib/data/sources";
import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import { REGIONS, regionOf } from "@/lib/jurisdictions/regions";
import { plural } from "@/lib/text/plural";
import { CIVICA_CALCULATION_LABEL } from "@/lib/provenance/publisher-attribution";
import { browserPartyRows, type BrowserPartyRow, type PartyBrowserModel } from "@/lib/parties/browser-model";

/** Every dot references one shared legend of the page's few sources. */
const SOURCE_SCOPE = "parties";
const ALL = "all";
/** Rows drawn at first: the full list is close to a thousand. */
const PAGE_SIZE = 25;

const NO_SOURCE = <DataValueState status="missing" label="Unknown" reason="The source of these seats is unknown." />;

/**
 * Who published this party's seats, read from the record of the chamber and
 * never assumed: IPU Parline and Wikidata cover different chambers. A chamber
 * whose record names nobody says so.
 */
function CompositionSource({ party }: { party: BrowserPartyRow }) {
  const source = party.seatsSource;
  if (!source) return NO_SOURCE;
  const retrieved = formatPublicDate(source.retrievedAt, "month");
  return (
    <>
      <a href={source.url}>{sourceLabel(source.id)}</a>, {retrieved}
      <span className="data-table__meta party-licence">{source.license}</span>
    </>
  );
}

const NOT_PLACED = <DataValueState status="not_observed" label="Not placed" reason="V-Party has no position Civica can match to this party." />;
const NO_PARTY = <DataValueState status="not_applicable" label="Not one party" />;

/** V-Party's figure, or why there is none: the same verdict that keeps a party off the chart above. */
function Position({ party, children }: { party: BrowserPartyRow; children: ReactNode }) {
  if (party.position) return children;
  if (party.group) return NO_PARTY;
  if (!party.leftOut) return NOT_PLACED;
  const { reason, codedYear } = party.leftOut;
  return (
    <>
      <DataValueState status="not_observed" label="Not shown" />
      <span className="data-table__meta">{exclusionText({ reason, party: { position: { codedYear } } })}</span>
    </>
  );
}
const NOT_RECORDED = <DataValueState status="not_observed" label="Unknown" />;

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
          {party.group ? ", not one party" : null}
        </span>
      </>
    ),
  },
  {
    id: "seats",
    label: "Seats",
    numeric: true,
    sortValue: (party) => party.seatCount,
    cell: (party) => (
      <>
        {formatPublicNumber(party.seatCount)}{" "}
        {party.seatsSource ? <SourceDot source={party.seatsSource.id} retrievedAt={party.seatsSource.retrievedAt} legendScope={SOURCE_SCOPE} /> : <span className="data-table__meta">no source</span>}
      </>
    ),
  },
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
    cell: (party) => (
      <Position party={party}>
        {party.position ? formatChartValue(party.position.economicLR, { digits: 2 }) : null}
        <span className="data-table__meta">{`rated ${party.position?.codedYear}`}</span>
      </Position>
    ),
  },
  {
    id: "anti-pluralism",
    priority: 2,
    label: "Anti-pluralism",
    meta: "V-Party, 0 to 1",
    numeric: true,
    sortValue: (party) => party.position?.antiPlural ?? null,
    cell: (party) => (party.position || !party.leftOut ? <Position party={party}>{party.position?.antiPlural.toFixed(2)}</Position> : <DataValueState status="not_observed" label="Not shown" />),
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

  const searchTexts = useMemo(
    () => new Map(parties.map((party) => [party.id, plain(`${party.partyName} ${party.country.name} ${party.chamber}`)])),
    [parties],
  );
  const inRegion = useMemo(
    () => countries.filter(({ region: name }) => region === ALL || regionOf(name) === region),
    [countries, region],
  );
  const shown = useMemo(() => {
    const words = plain(query.trim()).split(/\s+/);
    return parties.filter((party) => {
      if (region !== ALL && regionOf(party.country.region) !== region) return false;
      if (country !== ALL && party.country.slug !== country) return false;
      if (placed && !party.position) return false;
      if (governing && party.coalitionStatus !== "in_government") return false;
      const text = searchTexts.get(party.id) ?? "";
      return words.every((word) => text.includes(word));
    });
  }, [parties, searchTexts, query, region, country, placed, governing]);

  const groups = shown.filter(({ group }) => group).length;

  return (
    <>
      <Filters label="Filter parties">
        <SearchField label="Search parties, countries, or chambers" placeholder="Search parties, countries, or chambers…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Select
          label="Region"
          value={region}
          options={[{ value: ALL, label: "All regions" }, ...REGIONS.map((name) => ({ value: name, label: name }))]}
          onValueChange={(next) => {
            setRegion(next);
            if (next !== ALL && regionOf(countries.find(({ slug }) => slug === country)?.region) !== next) setCountry(ALL);
          }}
        />
        <Select label="Country" value={country} options={[{ value: ALL, label: "All countries" }, ...inRegion.map(({ slug, name }) => ({ value: slug, label: name }))]} onValueChange={setCountry} />
        <Checkbox label="With a V-Party position" checked={placed} onChange={(event) => setPlaced(event.target.checked)} />
        <Checkbox label="In government" checked={governing} onChange={(event) => setGoverning(event.target.checked)} />
      </Filters>
      <p className="politics-count" role="status">
        Showing {formatPublicNumber(shown.length)} of {formatPublicNumber(parties.length)} rows: {plural(shown.length - groups, "party", "parties")}
        {groups > 0 ? ` and ${plural(groups, "row")} of independents or others` : ""}. A party in two chambers has a row in each.
      </p>
      {shown.length > 0 ? (
        <>
          <SourceDotLegend scope={SOURCE_SCOPE} dots={model.sources.map(({ id, retrievedAt }) => ({ source: id, retrievedAt }))} />
          <ChartArrival>
            <DataTable
            caption="Parties holding seats in a national chamber"
            captionHidden
            columns={COLUMNS}
            rows={shown}
            rowKey={(party) => party.id}
            sort={{ by: "seats", direction: "descending" }}
            limit={{ rows: PAGE_SIZE, noun: "rows" }}
          />
          </ChartArrival>
        </>
      ) : (
        <EmptyState title="No party matches.">
          <p>Try fewer letters, another region, or all countries.</p>
        </EmptyState>
      )}
      <div className="politics-notes">
        <Note>
          <p>
            Civica knows which parties govern in {formatPublicNumber(facets.chambersWithGovernment)} of {formatPublicNumber(facets.chambers)} chambers, so
            &ldquo;Unknown&rdquo; in the others does not mean that a party is in opposition.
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
          {formatPublicNumber(chambers.length)} {chambers.length === 1 ? "chamber is" : "chambers are"} left out, because no publisher can be named for their seats by party or because the figures cannot describe the
          current members
        </>
      }
    >
      <ul className="withheld-chambers">
        {chambers.map((entry) => (
          <li key={entry.id}>
            <strong>
              {entry.country}, {entry.chamber}.
            </strong>{" "}
            {entry.reason} Source: {entry.sourceId ? sourceLabel(entry.sourceId) : "unknown"}.
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}
