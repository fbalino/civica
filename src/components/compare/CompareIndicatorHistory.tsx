"use client";

import { useMemo, useState } from "react";

import { IndicatorPanels } from "@/components/charts/time";
import { DataValueState } from "@/components/DataValueState";
import { Button } from "@/components/editorial/Button";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { EmptyState } from "@/components/editorial/Notice";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { SourceDot } from "@/components/SourceDot";
import {
  HISTORY_SPANS,
  historyFinding,
  historyPanels,
  historyRecords,
  historyYears,
  type CountryHistory,
  type HistoryRecord,
  type HistorySpan,
} from "@/lib/compare/history";
import { sourceLabel } from "@/lib/data/sources";

export function CompareIndicatorHistory({
  countries,
  downloadableSourceIds,
  sourceFreshness,
}: {
  countries: readonly CountryHistory[];
  downloadableSourceIds: readonly string[];
  sourceFreshness: Record<string, string | null> | null;
}) {
  const panels = useMemo(() => historyPanels(countries), [countries]);
  const records = useMemo(() => historyRecords(countries, panels), [countries, panels]);
  const [span, setSpan] = useState<HistorySpan>("50");
  const years = historyYears(panels, span);
  if (!years) {
    return (
      <EmptyState title="No publisher has figures over time for these countries">
        <p>Civica holds no series for them. That says nothing about whether they changed.</p>
      </EmptyState>
    );
  }

  const { title, change } = historyFinding(countries, panels, years);

  return (
    <>
      <IndicatorPanels
        beside
        title={title}
        description={
          <>
            <p>
              Each panel is one publisher on its own full scale. A line stops
              where a year has no published value.
            </p>
            <div className="compare-tool">
              <SegmentedControl ariaLabel="Years shown" value={span} options={HISTORY_SPANS} onChange={setSpan} />
            </div>
          </>
        }
        notes={change ? <p>The change in the title is Civica&rsquo;s subtraction of two published values, over the years that every country has.</p> : undefined}
        source="The publisher of each measure stands under its name. All but the World Bank’s are read through Our World in Data."
        years={years}
        countries={countries.map(({ place }) => ({ key: place.slug, label: place.name, color: place.color }))}
        panels={panels.map(({ entry, scale, values }) => ({
          id: `${entry.sourceId}:${entry.indicator}`,
          measure: entry.shortLabel,
          publisher: sourceLabel(entry.sourceId),
          provenance: sourceFreshness ? <SourceDot source={entry.sourceId} retrievedAt={sourceFreshness[entry.sourceId] ?? null} /> : "(date of reading temporarily unavailable)",
          range: scale.range,
          reading: scale.reading,
          format: { digits: scale.digits },
          cadence: scale.cadence,
          values,
        }))}
      />
      <Disclosure summary="Definitions, years held, and downloads" meta={`${records.length} series`}>
        <dl className="compare-definitions">
          {panels.map(({ entry, scale }) => (
            <div key={`${entry.sourceId}:${entry.indicator}`}>
              <dt>{entry.label}</dt>
              <dd>
                {entry.definition} {entry.expectedCadence}. {scale.note}
              </dd>
            </div>
          ))}
        </dl>
        <DataTable
          caption="Publisher vintages, years, and files"
          narrow="stack"
          rows={records}
          rowKey={({ id }) => id}
          columns={[
            { id: "measure", label: "Measure and country", cell: ({ entry, country }) => `${entry.shortLabel}, ${country.name}` },
            { id: "years", label: "Years held", cell: ({ years: held, breaks }) => <YearsHeld years={held} breaks={breaks} /> },
            { id: "vintage", label: "Publisher vintage", cell: ({ releases }) => releases.join(", ") },
            { id: "files", label: "Files", cell: (record) => <Files record={record} allowed={downloadableSourceIds.includes(record.entry.sourceId)} /> },
          ]}
        />
      </Disclosure>
    </>
  );
}

function YearsHeld({ years, breaks }: Pick<HistoryRecord, "years" | "breaks">) {
  if (years.length === 0) return <DataValueState status="not_observed" reason="No observation for this country in this source series." />;
  return (
    <span>
      {Math.min(...years)}–{Math.max(...years)} · {years.length} observations{" "}
      {breaks > 0 ? ` · ${breaks} ${breaks === 1 ? "break" : "breaks"}` : ""}
    </span>
  );
}

function Files({ record: { entry, country, years }, allowed }: { record: HistoryRecord; allowed: boolean }) {
  if (years.length === 0) return null;
  if (!allowed) return "Not offered: the publisher’s terms do not yet allow a copy here.";
  const href = (format: "json" | "csv") =>
    `/api/countries/${encodeURIComponent(country.slug)}/indicator-history?${new URLSearchParams({ format, indicator: entry.indicator, source: entry.sourceId })}`;
  const about = <span className="sr-only">, {entry.shortLabel}, {country.name}</span>;
  return (
    <span className="compare-files">
      <Button href={href("json")} variant="text" size="sm">Download JSON{about}</Button>
      <Button href={href("csv")} variant="text" size="sm">Download CSV{about}</Button>
    </span>
  );
}
