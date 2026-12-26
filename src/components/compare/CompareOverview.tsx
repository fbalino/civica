import type { ReactNode } from "react";

import { AreaCompare, BarCell } from "@/components/charts/distribution";
import { timesText, type AreaRow } from "@/components/charts/distribution/AreaCompare";
import { hasPlace } from "@/components/charts/world/layout";
import { drawnLand } from "@/components/charts/world/locator";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Note } from "@/components/editorial/Notice";
import { SourceCard } from "@/components/sources/SourceCard";
import { SourceDot } from "@/components/SourceDot";
import type { ComparedPlace } from "@/lib/compare/compared";
import type { ComparedCountry } from "@/lib/compare/load-comparison";
import { writtenDate } from "@/lib/country/dates";
import { alsoInWords, bodyInWords, chairInWords, contestedInWords, insteadInWords, outdatedInWords, POST_WORDS, refutedInWords, topPosts } from "@/lib/country/top-posts";
import type { LeaderSource, PostToday } from "@/lib/country/leaders";
import { formatGdp } from "@/lib/data/format-gdp";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import type { getGovernmentStructure } from "@/lib/db/queries-government";
import { calendarDate } from "@/lib/elections/date-status";
import { factTitle } from "@/lib/factbook/reconcile/fact-format";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import type { HeadsList } from "@/lib/factbook/listed-heads";
import { shownBasis, shownProjection, shownWhen } from "@/lib/factbook/reconcile/source-comparison";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import { formatArea, formatPopulation, formatPublicNumber } from "@/lib/i18n/presentation";
import { lowerFirst } from "@/lib/text/case";
import { inSentence } from "@/lib/text/place-in-sentence";
import { governmentInWords } from "@/lib/text/clean";
import { compareColumns, type CompareRow } from "./CompareColumnHeader";

type Jurisdiction = Pick<
  ComparedCountry,
  "population" | "gdpBillions" | "areaSqKm" | "languages" | "currency" | "capital" | "governmentType" | "governmentTypeDetail" | "continent"
>;
/** With the Factbook's lines on the two top offices and the CIA's list of world leaders, to set beside the officeholder record. */
export type GovernmentStructure = Awaited<ReturnType<typeof getGovernmentStructure>> & { factbook: unknown; headsList: HeadsList | null };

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

/** "2025, in current international dollars": when a figure is for, whether its producer projected it, and what it counts, because the next column may differ. */
function countedAs({ facts }: OverviewCountry, factKey: string): { when: string | null; projection: string | null; basis: string | null } {
  const fact = facts?.[factKey];
  if (!fact?.canonical) return { when: null, projection: null, basis: null };
  const when = shownWhen(fact);
  return { when: when && fact.canonical.valueType === "projected" && !when.startsWith("forecast") ? `forecast for ${when}` : when, projection: shownProjection(fact, factKey), basis: shownBasis(fact, factKey) };
}

interface AmountRow {
  factKey: string;
  stored: (jurisdiction: Jurisdiction) => number | null;
  print: (value: number) => string;
}

/**
 * Amounts are compared by eye: every bar of a row runs from zero to the largest
 * of them. Dollars of different years do not share a scale, so such a row has
 * no bars. The names come from `factTitle`, as on the country's own page.
 */
const AMOUNTS: readonly AmountRow[] = [
  { factKey: "population_total", stored: ({ population }) => population, print: formatPopulation },
  { factKey: "area_total_km2", stored: ({ areaSqKm }) => areaSqKm, print: formatArea },
  { factKey: "gdp_ppp_usd_billions", stored: ({ gdpBillions }) => gdpBillions, print: (value) => formatGdp(value * 1_000_000_000) ?? "" },
  { factKey: "gdp_per_capita_usd", stored: () => null, print: (value) => `$${formatPublicNumber(Math.round(value))}` },
  { factKey: "life_expectancy_years", stored: () => null, print: (value) => `${value.toFixed(1)} years` },
  { factKey: "median_age", stored: () => null, print: (value) => `${value.toFixed(1)} years` },
];

const amountOf = ({ facts, jurisdiction }: OverviewCountry, { factKey, stored }: AmountRow): number | null =>
  facts?.[factKey]?.canonical?.factValueNumeric ?? stored(jurisdiction);

function amountRow(countries: readonly OverviewCountry[], row: AmountRow): CompareRow | null {
  const amounts = countries.map((country) => amountOf(country, row));
  const held = amounts.filter((amount) => amount !== null);
  // Nobody has it, so it is not a row of gaps. During an outage nobody knows that.
  if (held.length === 0 && countries.every(({ facts }) => facts !== null)) return null;
  const label = factTitle(row.factKey);
  const counted = countries.map((country) => countedAs(country, row.factKey));
  const oneScale = new Set(counted.flatMap(({ basis }) => basis ?? [])).size < 2;
  return {
    id: row.factKey,
    label,
    cells: countries.map((country, index) => {
      const amount = amounts[index];
      if (amount === null) return nothingFor(country);
      const said = [counted[index].when, counted[index].projection, counted[index].basis].filter(Boolean).join(", ");
      const figure = (
        <>
          <Figure country={country} factKey={row.factKey} label={label} value={row.print(amount)} />
          {said ? <span className="compare-aside">{said}</span> : null}
        </>
      );
      return oneScale ? (
        <BarCell key={country.place.slug} value={amount} max={Math.max(...held)} color={country.place.color}>
          {figure}
        </BarCell>
      ) : (
        figure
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

/** Under this, in km², the map holds a country in a few corners: an outline would show a shape it does not have. */
const DRAWN_FROM = 10_000;

/** From this difference on, a reader sees that an outline and its figure do not match. */
const VISIBLE_GAP = 0.1;
/** From this share on, land outside the frame is the reason. */
const LEFT_OUT = 0.05;

/**
 * What a reader has to know where an outline shows clearly less, or more, land
 * than the published area counts: the headline is worked out from the figures,
 * and the eye compares the shapes.
 */
export function outlineGap(label: string, iso3: string, area: number): { inTitle: string; words: string } | null {
  const { area: drawn, leftOut } = drawnLand(iso3);
  const share = drawn / area;
  if (Math.abs(share - 1) < VISIBLE_GAP) return null;
  const name = inSentence(label);
  if (share < 1 && leftOut >= LEFT_OUT) return { inTitle: ", counting distant parts that are not drawn", words: `The figure of ${name} counts parts that lie far from the rest, about ${Math.round(leftOut * 100)}% of its land on this map. Its outline leaves them out.` };
  return { inTitle: ", by their published areas", words: `The outline of ${name} on this map shows about ${Math.round(share * 100)}% of the published area: the map and the publisher do not measure the same ground.` };
}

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
  const gaps = new Map(seen.flatMap((row) => (row.iso3 ? [[row, outlineGap(row.label, row.iso3, row.area)] as const] : [])));
  const inTitle = [largest, smallest].flatMap((row) => gaps.get(row)?.inTitle ?? [])[0] ?? "";
  const title =
    (largest.area / smallest.area < 1.05
      ? `${largest.label} and ${smallest.label} are about the same size`
      : `${largest.label} is ${timesText(largest.area / smallest.area)} the size of ${smallest.label}`) + inTitle;
  return (
    <AreaCompare
      beside
      columns
      title={title}
      description={["Every outline is drawn to one scale, from an equal-area map. The figures are square kilometers of land and inland water.", ...seen.flatMap((row) => gaps.get(row)?.words ?? [])].join(" ")}
      notes={<p>Civica divided one published area by the other.</p>}
      source="The source of each area is in the table below."
      rows={rows}
    />
  );
}

const isQid = (name: string) => /^Q\d+$/.test(name);

/** Who holds the two top offices, by the rule of the country's own page. */
function holdersOf({ currentTerms, offices, factbook, headsList }: GovernmentStructure) {
  const rows = currentTerms.flatMap(({ term, person }) => {
    const office = offices.find(({ id }) => id === term.officeId);
    return office && !isQid(person.name) ? [{ personName: person.name, officeName: office.name, officeType: office.officeType ?? "unknown", partyName: term.partyName, startDate: term.startDate, endDate: null, isCurrent: true }] : [];
  });
  return topPosts(rows, factbook, calendarDate(new Date()), headsList);
}

function Holder({ holder, source, list, wikidataReadAt }: { holder: { person: string; since: string | null }; source: LeaderSource; list: PostToday["list"]; wikidataReadAt: string | null }) {
  const dot = { wikidata: { source: "wikidata", retrievedAt: wikidataReadAt }, cia: { source: "cia_factbook", retrievedAt: CIA_FACTBOOK_RETRIEVED_AT }, roster: { source: "cia_world_leaders", retrievedAt: list?.readOn ?? null, upstreamVintage: list?.listedOn } }[source];
  return (
    <>
      {holder.person} <SourceDot {...dot} />
      {source === "roster" && list ? <span className="compare-aside">on the CIA’s list of {writtenDate(list.listedOn)}</span> : null}
      {holder.since ? <span className="compare-aside">since {writtenDate(holder.since)}</span> : null}
    </>
  );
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
      const post = holdersOf(government)[officeType];
      if (!post) return absent;
      return (
        <>
          {(post.each ?? [post.holder]).map((holder) => <Holder key={holder.person} holder={holder} source={post.source} list={post.list} wikidataReadAt={wikidataReadAt} />)}
          {/* What the names alone would leave out: a co-holder the sources differ on, a council on record, or an older president. */}
          {[post.also && alsoInWords(post.also), post.chair && chairInWords(post.chair), post.instead && insteadInWords(post.instead), post.body && bodyInWords(post.body), post.refuted && refutedInWords(post.refuted), post.outdated && outdatedInWords(post.outdated), contestedInWords(post, POST_WORDS[officeType])].map((line) => (line ? <span key={line} className="compare-aside">{line}</span> : null))}
          {post.other ? (
            <>
              <span className="compare-aside">The sources differ. The other name:</span>
              <Holder holder={post.other.holder} source={post.other.source} list={post.list} wikidataReadAt={wikidataReadAt} />
            </>
          ) : null}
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
