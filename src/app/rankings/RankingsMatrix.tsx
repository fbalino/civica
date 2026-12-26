"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { BarCell, Beeswarm, type BeeswarmColorBy } from "@/components/charts/distribution";
import { DataValueState } from "@/components/DataValueState";
import { CountryFlag } from "@/components/CountryFlag";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { Button } from "@/components/editorial/Button";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { Filters } from "@/components/editorial/Field";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { continentColor, linearScale, logScale, rampColor } from "@/lib/charts";
import type { RankingCountryRow } from "@/lib/db/queries-rankings";
import {
  inWords,
  measured,
  measureSources,
  placeOf,
  printed,
  rankingFinding,
  rankingMeasure,
  RANKING_MEASURES,
  type MeasureSource,
  type RankingMeasure,
} from "@/lib/rankings/measures";
import type { Sort } from "@/lib/ui/table-order";

/** Every dot references one shared legend of the table's few disclosures. */
const SOURCE_SCOPE = "rankings";

type Continents = Readonly<Record<string, string | null>>;

/** The page as the cache holds it, and as it stays without scripts. */
export function DefaultRankings({ rows, continents = {} }: { rows: RankingCountryRow[]; continents?: Continents }) {
  return <Rankings rows={rows} continents={continents} initial={null} />;
}

/** The measure named by the address. Render it under `<Suspense>`. */
export function RankingsMatrix({ rows, continents = {} }: { rows: RankingCountryRow[]; continents?: Continents }) {
  return <Rankings rows={rows} continents={continents} initial={useSearchParams().get("by")} />;
}

/**
 * One measure at a time: where every country falls on it, then the table in
 * its order. The choice, a heading, and the bars always speak of one measure.
 */
function Rankings({ rows, continents, initial }: { rows: RankingCountryRow[]; continents: Continents; initial: string | null }) {
  const [measure, setMeasure] = useState(() => rankingMeasure(initial));
  const [sort, setSort] = useState<Sort>({ by: measure.id, direction: "descending" });
  const [here, setHere] = useState<{ slug: string; name: string } | null>(null);
  const [colorBy, setColorBy] = useState<BeeswarmColorBy>("value");

  function order(next: Sort) {
    setSort(next);
    if (next.by === "country" || next.by === measure.id) return;
    setMeasure(rankingMeasure(next.by));
    window.history.replaceState(null, "", `/rankings?by=${next.by}`);
  }

  return (
    <>
      <Filters label="What to order by">
        <SegmentedControl
          ariaLabel="Order by"
          value={measure.id}
          options={RANKING_MEASURES.map(({ id, label }) => ({ value: id, label }))}
          onChange={(by) => order({ by, direction: "descending" })}
        />
      </Filters>
      <Distribution
        rows={rows}
        continents={continents}
        measure={measure}
        here={here}
        onChoose={setHere}
        colorBy={colorBy}
        onColorByChange={setColorBy}
      />
      <MeasureTable
        rows={rows}
        continents={continents}
        measure={measure}
        sort={sort}
        onSort={order}
        here={here?.slug}
        colorBy={colorBy}
      />
    </>
  );
}

/** Same axis domain as Beeswarm, so table bars and dots always share one color mapping. */
function measureRampDomain(values: readonly { value: number }[], measure: RankingMeasure): readonly [number, number] {
  if (measure.full === 100) return [0, 100];
  const sized = measure.powers ? values.filter(({ value }) => value > 0) : values;
  const nums = (sized.length > 0 ? sized : values).map(({ value }) => value);
  if (nums.length === 0) return [0, 1];
  const low = Math.min(...nums);
  const high = Math.max(...nums);
  const reach: [number, number] = low === high ? [low - 1, high + 1] : [low, high];
  const scale = measure.powers ? logScale({ domain: reach }) : linearScale({ domain: reach, nice: true });
  return scale.domain;
}

function Distribution({ rows, continents, measure, here, onChoose, colorBy, onColorByChange }: {
  rows: RankingCountryRow[];
  continents: Continents;
  measure: RankingMeasure;
  here: { slug: string; name: string } | null;
  onChoose: (country: { slug: string; name: string } | null) => void;
  colorBy: BeeswarmColorBy;
  onColorByChange: (next: BeeswarmColorBy) => void;
}) {
  const countries = useMemo(
    () => measured(rows, measure.id).map((country) => ({ ...country, group: continents[country.key] ?? null })),
    [rows, measure, continents],
  );
  const sources = useMemo(() => measureSources(rows, measure.id), [rows, measure]);
  const options = useMemo(() => countries.map(({ key, name }) => ({ slug: key, name, iso2: rows.find((row) => row.slug === key)?.iso2 ?? null })), [countries, rows]);
  const place = here ? placeOf(countries, here.slug) : null;
  const standing = !here
    ? null
    : place
      ? `${here.name}, ${inWords(measure, place.value)}: number ${place.place} of ${place.of} from the highest figure, by Civica’s count.`
      : `${here.name} has no figure on this measure.`;
  const standingId = useId();
  const find = useRef<HTMLDivElement>(null);
  const before = useRef(here?.slug);
  // The control that was pressed goes away, so the focus moves to the one that took its place.
  useEffect(() => {
    if (before.current === here?.slug) return;
    before.current = here?.slug;
    find.current?.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true });
  }, [here?.slug]);

  /** The row is in the page whatever its place, and out of "Show more" while it is chosen. */
  function showRow() {
    const row = document.querySelector<HTMLElement>(`#every-country tr[data-row="${CSS.escape(here?.slug ?? "")}"]`);
    row?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    row?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  }

  return (
    <section className="rankings-distribution" aria-label="Where every country falls">
      <Beeswarm
        beside
        headingLevel={2}
        title={rankingFinding(measure, countries)}
        description={
          <>
            <p>{measure.about}</p>
            <div className="rankings-find" ref={find}>
              {here ? (
                <>
                  <p id={standingId}>{standing}</p>
                  <div className="rankings-find__actions">
                    <Button variant="secondary" size="sm" onClick={showRow} aria-describedby={standingId}>
                      Go to its row
                    </Button>
                    <Button variant="quiet" size="sm" onClick={() => onChoose(null)}>
                      Stop showing {here.name}
                    </Button>
                  </div>
                </>
              ) : (
                <CountrySearchCombobox countries={options} placeholder="Find a country in it" ariaLabel="Find a country in the chart" onSelect={onChoose} />
              )}
            </div>
          </>
        }
        source={<Sources sources={sources} />}
        measure={measure.axis}
        values={countries}
        format={measure.format}
        powers={measure.powers}
        domain={measure.full === 100 ? [0, 100] : undefined}
        selected={here?.slug}
        colorBy={colorBy}
        onColorByChange={onColorByChange}
        groupLabel="Continent"
        table={{ href: "#every-country", label: "Every figure is in the table below" }}
        population={{ count: rows.length, name: "sovereign states" }}
      />
    </section>
  );
}

function Sources({ sources }: { sources: readonly MeasureSource[] }) {
  return (
    <>
      {sources.length > 1 ? "Sources: " : "Source: "}
      {sources.map(({ source, label, retrievedAt, countries }, index) => (
        <span key={source}>
          {index > 0 ? "; " : ""}
          {label} <SourceDot source={source} retrievedAt={retrievedAt} legendScope={SOURCE_SCOPE} />
          {sources.length > 1 ? ` for ${countries}` : ""}
        </span>
      ))}
      .
    </>
  );
}

function MeasureTable({ rows, continents, measure: chosen, sort, onSort, here, colorBy }: {
  rows: RankingCountryRow[];
  continents: Continents;
  measure: RankingMeasure;
  sort: Sort;
  onSort: (next: Sort) => void;
  here?: string;
  colorBy: BeeswarmColorBy;
}) {
  const columns = useMemo((): Column<RankingCountryRow>[] => {
    const activeValues = measured(rows, chosen.id);
    const largest = Math.max(...activeValues.map(({ value }) => value));
    const rampDomain = measureRampDomain(activeValues, chosen);
    const hasContinents = Object.values(continents).some(Boolean);
    return [
      {
        id: "country",
        label: "Country",
        sortValue: (row) => row.name,
        cell: (row) => (
          <Link href={`/country/${row.slug}`} className="rankings-country" prefetch={false}>
            <CountryFlag iso2={row.iso2} size={20} />
            <span>{row.name}</span>
          </Link>
        ),
      },
      ...RANKING_MEASURES.map((measure): Column<RankingCountryRow> => {
        const isChosen = measure.id === chosen.id;
        const sources = measureSources(rows, measure.id);
        return {
          id: measure.id,
          label: measure.label,
          numeric: true,
          priority: isChosen ? 1 : 3,
          meta: (
            <>
              {measure.unit}
              <br />
              {sources[0]?.label}
              {sources.length > 1 ? ` and ${sources.length - 1} more` : ""}
            </>
          ),
          sortValue: (row) => row.metrics[measure.id]?.value ?? null,
          cell: (row) => {
            const cell = row.metrics[measure.id];
            if (!cell) return <DataValueState status="missing" label="Not on record" reason="Civica holds no figure for this country on this measure" />;
            const figure = (
              <>
                {printed(measure, cell.value)}{" "}
                <SourceDot source={cell.source} retrievedAt={cell.retrievedAt} legendScope={SOURCE_SCOPE} />
              </>
            );
            if (!isChosen) return figure;
            const barColor =
              colorBy === "group" && hasContinents
                ? continentColor(continents[row.slug])
                : rampColor(cell.value, { ramp: "sequential", domain: rampDomain, powers: measure.powers });
            return <BarCell value={cell.value} max={measure.full ?? largest} color={barColor}>{figure}</BarCell>;
          },
        };
      }),
    ];
  }, [rows, continents, chosen, colorBy]);

  return (
    <section className="rankings-order" id="every-country">
      <SourceDotLegend scope={SOURCE_SCOPE} dots={rows.flatMap((row) => Object.values(row.metrics))} />
      <DataTable
        caption={`${rows.length} sovereign states. Press a column heading to sort.`}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.slug}
        sort={sort}
        onSort={onSort}
        selected={here}
        limit={{ rows: 40, noun: "countries", keep: true }}
      />
    </section>
  );
}
