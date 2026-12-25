"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { BarCell, Beeswarm } from "@/components/charts/distribution";
import { CountryFlag } from "@/components/CountryFlag";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { Button } from "@/components/editorial/Button";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { Filters } from "@/components/editorial/Field";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import type { RankingCountryRow } from "@/lib/db/queries-rankings";
import {
  measured,
  measureSources,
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

/** The page as the cache holds it, and as it stays without scripts. */
export function DefaultRankings({ rows }: { rows: RankingCountryRow[] }) {
  return <Rankings rows={rows} initial={null} />;
}

/** The measure named by the address. Render it under `<Suspense>`. */
export function RankingsMatrix({ rows }: { rows: RankingCountryRow[] }) {
  return <Rankings rows={rows} initial={useSearchParams().get("by")} />;
}

/**
 * One measure at a time: where every country falls on it, then the table in
 * its order. The choice, a heading, and the bars always speak of one measure.
 */
function Rankings({ rows, initial }: { rows: RankingCountryRow[]; initial: string | null }) {
  const [measure, setMeasure] = useState(() => rankingMeasure(initial));
  const [sort, setSort] = useState<Sort>({ by: measure.id, direction: "descending" });
  const [here, setHere] = useState<{ slug: string; name: string } | null>(null);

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
      <Distribution rows={rows} measure={measure} here={here} onChoose={setHere} />
      <MeasureTable rows={rows} measure={measure} sort={sort} onSort={order} here={here?.slug} />
    </>
  );
}

function Distribution({ rows, measure, here, onChoose }: {
  rows: RankingCountryRow[];
  measure: RankingMeasure;
  here: { slug: string; name: string } | null;
  onChoose: (country: { slug: string; name: string } | null) => void;
}) {
  const countries = useMemo(() => measured(rows, measure.id), [rows, measure]);
  const sources = useMemo(() => measureSources(rows, measure.id), [rows, measure]);
  const options = useMemo(() => countries.map(({ key, name }) => ({ slug: key, name, iso2: rows.find((row) => row.slug === key)?.iso2 ?? null })), [countries, rows]);
  return (
    <section className="rankings-distribution" aria-label="Where every country falls">
      <Beeswarm
        beside
        headingLevel={2}
        title={rankingFinding(measure, countries)}
        description={
          <>
            <p>{measure.about}</p>
            <div className="rankings-find">
              {here ? (
                <Button variant="quiet" size="sm" onClick={() => onChoose(null)}>
                  Stop showing {here.name}
                </Button>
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

function MeasureTable({ rows, measure: chosen, sort, onSort, here }: {
  rows: RankingCountryRow[];
  measure: RankingMeasure;
  sort: Sort;
  onSort: (next: Sort) => void;
  here?: string;
}) {
  const columns = useMemo((): Column<RankingCountryRow>[] => {
    const largest = Math.max(...measured(rows, chosen.id).map(({ value }) => value));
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
            if (!cell) return null;
            const figure = (
              <>
                {printed(measure, cell.value)}{" "}
                <SourceDot source={cell.source} retrievedAt={cell.retrievedAt} legendScope={SOURCE_SCOPE} />
              </>
            );
            return isChosen ? <BarCell value={cell.value} max={measure.full ?? largest}>{figure}</BarCell> : figure;
          },
        };
      }),
    ];
  }, [rows, chosen]);

  return (
    <section className="rankings-order" id="every-country">
      <SourceDotLegend scope={SOURCE_SCOPE} dots={rows.flatMap((row) => Object.values(row.metrics))} />
      <DataTable
        caption={`${rows.length} jurisdictions. Press a heading to order by it.`}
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
