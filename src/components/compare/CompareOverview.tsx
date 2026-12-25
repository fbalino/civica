import type { ReactNode } from "react";

import { AreaCompare, BarCell } from "@/components/charts/distribution";
import { timesText, type AreaRow } from "@/components/charts/distribution/AreaCompare";
import { hasPlace } from "@/components/charts/world/layout";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Note } from "@/components/editorial/Notice";
import { SourceCard } from "@/components/sources/SourceCard";
import { SourceDot } from "@/components/SourceDot";
import type { ComparedPlace } from "@/lib/compare/compared";
import type { ComparedCountry } from "@/lib/compare/load-comparison";
import { formatGdp } from "@/lib/data/format-gdp";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import type { getGovernmentStructure } from "@/lib/db/queries-government";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import { formatArea, formatPopulation, formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import { governmentInWords } from "@/lib/text/clean";
import { compareColumns, type CompareRow } from "./CompareColumnHeader";

type Jurisdiction = Pick<
  ComparedCountry,
  "population" | "gdpBillions" | "areaSqKm" | "languages" | "currency" | "capital" | "governmentType" | "governmentTypeDetail" | "continent"
>;
export type GovernmentStructure = Awaited<ReturnType<typeof getGovernmentStructure>>;

export interface OverviewCountry {
  place: ComparedPlace;
  jurisdiction: Jurisdiction;
  /**
   * Reconciled facts by key. A fact without one falls back to the stored value
   * and says it has no source record. Null while they cannot be read.
   */
  facts: Readonly<Record<string, ResolverOutput>> | null;
}

const absent = <span className="compare-absent">No value recorded</span>;
/** An outage is not an absence, so it never says that nothing is on record. */
const unavailable = <span className="compare-absent">Temporarily unavailable</span>;
const nothingFor = ({ facts }: Pick<OverviewCountry, "facts">) => (facts === null ? unavailable : absent);

/** A reconciled figure behind its source card, or a stored one that says it has no source. */
function Figure({ country, factKey, label, value, source }: { country: OverviewCountry; factKey?: string; label: string; value: string; source?: ReactNode }) {
  const fact = factKey ? country.facts?.[factKey] : undefined;
  if (fact?.canonical) return <SourceCard source={factSourceRefOf(fact, factKey as string)} label={label} place={country.place.name} value={value} />;
  return (
    <>
      {value} {source ?? <span className="compare-aside">{country.facts === null ? "Source temporarily unavailable" : "No source record"}</span>}
    </>
  );
}

interface AmountRow {
  factKey: string;
  label: string;
  stored: (jurisdiction: Jurisdiction) => number | null;
  print: (value: number) => string;
}

/** Amounts are compared by eye: every bar of a row runs from zero to the largest of them. */
const AMOUNTS: readonly AmountRow[] = [
  { factKey: "population_total", label: "Population", stored: ({ population }) => population, print: formatPopulation },
  { factKey: "area_total_km2", label: "Area", stored: ({ areaSqKm }) => areaSqKm, print: formatArea },
  { factKey: "gdp_ppp_usd_billions", label: "GDP (PPP)", stored: ({ gdpBillions }) => gdpBillions, print: (value) => formatGdp(value * 1_000_000_000) ?? "" },
  { factKey: "gdp_per_capita_ppp", label: "GDP per person (PPP)", stored: () => null, print: (value) => `$${formatPublicNumber(Math.round(value))}` },
  { factKey: "life_expectancy_years", label: "Life expectancy", stored: () => null, print: (value) => `${value.toFixed(1)} years` },
  { factKey: "median_age", label: "Median age", stored: () => null, print: (value) => `${value.toFixed(1)} years` },
];

const amountOf = ({ facts, jurisdiction }: OverviewCountry, { factKey, stored }: AmountRow): number | null =>
  facts?.[factKey]?.canonical?.factValueNumeric ?? stored(jurisdiction);

function amountRow(countries: readonly OverviewCountry[], row: AmountRow): CompareRow | null {
  const amounts = countries.map((country) => amountOf(country, row));
  const held = amounts.filter((amount) => amount !== null);
  // Nobody has it, so it is not a row of gaps. During an outage nobody knows that.
  if (held.length === 0 && countries.every(({ facts }) => facts !== null)) return null;
  return {
    id: row.factKey,
    label: row.label,
    cells: countries.map((country, index) => {
      const amount = amounts[index];
      if (amount === null) return nothingFor(country);
      return (
        <BarCell key={country.place.slug} value={amount} max={Math.max(...held)} color={country.place.color}>
          <Figure country={country} factKey={row.factKey} label={row.label} value={row.print(amount)} />
        </BarCell>
      );
    }),
  };
}

/** The first clause is the answer; what follows it is a note for whoever wants it. */
function wordsCell(country: OverviewCountry, factKey: string, label: string, text: string | null): ReactNode {
  if (!text) return nothingFor(country);
  const cut = text.search(/;\s/);
  const [first, rest] = cut < 0 ? [text, ""] : [text.slice(0, cut), text.slice(cut + 1).trim()];
  return (
    <>
      <Figure country={country} factKey={factKey} label={label} value={first} />
      {rest ? (
        <Disclosure look="line" summary="Read the rest">
          {rest}
        </Disclosure>
      ) : null}
    </>
  );
}

function wordsRow(countries: readonly OverviewCountry[], factKey: string, label: string, stored: (jurisdiction: Jurisdiction) => string | null): CompareRow | null {
  const texts = countries.map(({ facts, jurisdiction }) => facts?.[factKey]?.canonical?.factValue ?? stored(jurisdiction));
  return texts.some(Boolean) || countries.some(({ facts }) => facts === null) ? { id: factKey, label, cells: countries.map((country, index) => wordsCell(country, factKey, label, texts[index])) } : null;
}

const present = (rows: readonly (CompareRow | null)[]) => rows.filter((row) => row !== null);

/** Land, people, and money: outlines on one scale, then one row for each figure. */
export function CompareOverview({ countries }: { countries: readonly OverviewCountry[] }) {
  if (countries.length === 0) return null;
  const places = countries.map(({ place }) => place);
  return (
    <>
      <Outlines countries={countries} />
      <DataTable
        caption="Reconciled figures. Press one to see every source behind it."
        narrow="columns"
        rows={present([
          ...AMOUNTS.map((row) => amountRow(countries, row)),
          wordsRow(countries, "capital", "Capital", ({ capital }) => capital),
          wordsRow(countries, "official_languages", "Languages", ({ languages }) => languages),
          wordsRow(countries, "currency_code", "Currency", ({ currency }) => currency),
          {
            id: "continent",
            label: "Continent",
            // Civica folds the CIA's eleven regions into continents.
            cells: countries.map(({ jurisdiction }) => (jurisdiction.continent ? <>{jurisdiction.continent} <span className="compare-aside">Civica grouping</span></> : absent)),
          },
        ])}
        rowKey={(row) => row.id}
        columns={compareColumns(places, "Figure")}
      />
    </>
  );
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Under this, in km², the map holds a country in a few corners: an outline would show a shape it does not have. */
const DRAWN_FROM = 10_000;

function Outlines({ countries }: { countries: readonly OverviewCountry[] }) {
  const areaRow = AMOUNTS[1];
  const rows = countries.map((country): AreaRow => {
    const area = amountOf(country, areaRow);
    const { slug: id, name: label, iso3, color } = country.place;
    if (area === null) return { id, label, area: 0, areaText: "Not on record", undrawn: "No area to draw" };
    const figure = { id, label, area, color, ...(area > 0 ? null : { areaText: "under 1" }) };
    if (!iso3 || !hasPlace(iso3)) return { ...figure, undrawn: "The map used here has no outline of it" };
    return area < DRAWN_FROM ? { ...figure, undrawn: "Too small to draw on this map" } : { ...figure, iso3 };
  });
  // One shape alone compares nothing.
  if (rows.filter(({ undrawn }) => !undrawn).length < 2) {
    return (
      <Note>
        <p>
          Outlines are not drawn for these countries. {rows.filter(({ undrawn }) => undrawn).map(({ label, undrawn }) => `${label}: ${lowerFirst(undrawn as string)}.`).join(" ")}
        </p>
      </Note>
    );
  }
  // The finding speaks of the outlines a reader can see.
  const seen = rows.filter(({ undrawn }) => !undrawn).sort((a, b) => b.area - a.area);
  const [largest, smallest] = [seen[0], seen[seen.length - 1]];
  const title =
    largest.area / smallest.area < 1.05
      ? `${largest.label} and ${smallest.label} are about the same size`
      : `${largest.label} is ${timesText(largest.area / smallest.area)} the size of ${smallest.label}`;
  return (
    <AreaCompare
      beside
      columns
      title={title}
      description="Every outline is drawn to one scale, from an equal-area map. The figures are square kilometers of land and inland water."
      notes={<p>Civica divided one published area by the other.</p>}
      source="The source of each area is in the table below."
      rows={rows}
    />
  );
}

const isQid = (name: string) => /^Q\d+$/.test(name);

function officeholder({ currentTerms, offices }: GovernmentStructure, officeType: "head_of_state" | "head_of_government") {
  const term = currentTerms.find(
    ({ term: { officeId }, person }) => offices.find(({ id }) => id === officeId)?.officeType === officeType && !isQid(person.name),
  );
  return term ? { name: term.person.name, since: term.term.startDate } : null;
}

export interface GovernedCountry {
  place: ComparedPlace;
  jurisdiction: Pick<Jurisdiction, "governmentType" | "governmentTypeDetail">;
  /** Null while it cannot be read. */
  government: GovernmentStructure | null;
}

/** The form of government in the CIA's words, and who holds the two highest offices. */
export function CompareGovernment({ countries, wikidataReadAt }: { countries: readonly GovernedCountry[]; wikidataReadAt: string | null }) {
  const holders = (officeType: "head_of_state" | "head_of_government") =>
    countries.map(({ government }) => {
      if (!government) return unavailable;
      const holder = officeholder(government, officeType);
      if (!holder) return absent;
      return (
        <>
          {holder.name} <SourceDot source="wikidata" retrievedAt={wikidataReadAt} />
          {holder.since ? <span className="compare-aside">since {formatPublicDate(holder.since, "short")}</span> : null}
        </>
      );
    });
  return (
    <DataTable
      caption="Who governs, and under which form of government"
      captionHidden
      narrow="columns"
      rows={[
        {
          id: "form",
          label: "Form of government",
          cells: countries.map(({ jurisdiction }) => {
            const form = governmentInWords(jurisdiction.governmentTypeDetail ?? jurisdiction.governmentType);
            return form ? <>{form} <SourceDot source="cia_factbook" retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} /></> : absent;
          }),
        },
        { id: "state", label: "Head of state", cells: holders("head_of_state") },
        { id: "government", label: "Head of government", cells: holders("head_of_government") },
      ]}
      rowKey={(row) => row.id}
      columns={compareColumns(countries.map(({ place }) => place), "Office")}
    />
  );
}
