import type { ReactNode } from "react";

import { AreaCompare, BarCell } from "@/components/charts/distribution";
import { timesText } from "@/components/charts/distribution/AreaCompare";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { SourceCard } from "@/components/sources/SourceCard";
import { SourceDot } from "@/components/SourceDot";
import type { ComparedPlace } from "@/lib/compare/compared";
import type { ComparedCountry } from "@/lib/compare/load-comparison";
import { formatGdp } from "@/lib/data/format-gdp";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import type { getGovernmentStructure } from "@/lib/db/queries-government";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import { formatPopulation, formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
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
  /** Reconciled facts by key. A fact without one falls back to the stored value and says it has no source record. */
  facts: Readonly<Record<string, ResolverOutput>>;
}

const absent = <span className="compare-absent">No value recorded</span>;

/** A reconciled figure behind its source card, or a stored one that says it has no source. */
function Figure({ country, factKey, label, value, source }: { country: OverviewCountry; factKey?: string; label: string; value: string; source?: ReactNode }) {
  const fact = factKey ? country.facts[factKey] : undefined;
  if (fact?.canonical) return <SourceCard source={factSourceRefOf(fact, factKey as string)} label={label} place={country.place.name} value={value} />;
  return (
    <>
      {value} {source ?? <span className="compare-aside">No source record</span>}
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
  { factKey: "area_total_km2", label: "Area", stored: ({ areaSqKm }) => areaSqKm, print: (value) => `${formatPublicNumber(value)} km²` },
  { factKey: "gdp_ppp_usd_billions", label: "GDP (PPP)", stored: ({ gdpBillions }) => gdpBillions, print: (value) => formatGdp(value * 1_000_000_000) ?? "" },
  { factKey: "gdp_per_capita_ppp", label: "GDP per person (PPP)", stored: () => null, print: (value) => `$${formatPublicNumber(Math.round(value))}` },
  { factKey: "life_expectancy_years", label: "Life expectancy", stored: () => null, print: (value) => `${value.toFixed(1)} years` },
  { factKey: "median_age", label: "Median age", stored: () => null, print: (value) => `${value.toFixed(1)} years` },
];

const amountOf = ({ facts, jurisdiction }: OverviewCountry, { factKey, stored }: AmountRow): number | null =>
  facts[factKey]?.canonical?.factValueNumeric ?? stored(jurisdiction);

function amountRow(countries: readonly OverviewCountry[], row: AmountRow): CompareRow | null {
  const amounts = countries.map((country) => amountOf(country, row));
  const held = amounts.filter((amount) => amount !== null);
  if (held.length === 0) return null;
  return {
    id: row.factKey,
    label: row.label,
    cells: countries.map((country, index) => {
      const amount = amounts[index];
      if (amount === null) return absent;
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
  if (!text) return absent;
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
  const texts = countries.map(({ facts, jurisdiction }) => facts[factKey]?.canonical?.factValue ?? stored(jurisdiction));
  return texts.some(Boolean) ? { id: factKey, label, cells: countries.map((country, index) => wordsCell(country, factKey, label, texts[index])) } : null;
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

/** Under this, in km², the map holds a country in a few corners: an outline would show a shape it does not have. */
const DRAWN_FROM = 10_000;

function Outlines({ countries }: { countries: readonly OverviewCountry[] }) {
  const areaRow = AMOUNTS[1];
  const rows = countries.flatMap((country) => {
    const area = amountOf(country, areaRow);
    const { slug, name, iso3, color } = country.place;
    return area && area >= DRAWN_FROM && iso3 ? [{ id: slug, label: name, area, iso3, color }] : [];
  });
  if (rows.length !== countries.length) return null;
  const [largest, ...others] = [...rows].sort((a, b) => b.area - a.area);
  const smallest = others[others.length - 1];
  return (
    <AreaCompare
      beside
      columns
      title={largest.area / smallest.area < 1.05 ? `${largest.label} and ${smallest.label} are about the same size` : `${largest.label} is ${timesText(largest.area / smallest.area)} the size of ${smallest.label}`}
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
  government: GovernmentStructure;
}

/** The form of government in the CIA's words, and who holds the two highest offices. */
export function CompareGovernment({ countries, wikidataReadAt }: { countries: readonly GovernedCountry[]; wikidataReadAt: string | null }) {
  const holders = (officeType: "head_of_state" | "head_of_government") =>
    countries.map(({ government }) => {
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
