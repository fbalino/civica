import type { ReactNode } from "react";

import { DataValueState } from "@/components/DataValueState";
import { Button } from "@/components/editorial/Button";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { IntentLink } from "@/components/IntentLink";
import { SourceMark } from "@/components/sources/SourceMark";
import { MEASURES } from "@/lib/country/evidence";
import { sourceLabel } from "@/lib/data/sources";
import type { IndicatorHistorySeries } from "@/lib/db/queries-indicators";
import { indicatorHistoryCatalogEntry, indicatorObservationBreaks } from "@/lib/indicators/history-catalog";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import { sourceRights } from "@/lib/rights/manifest";
import type { DataCite } from "./notes";

/**
 * What each series behind the charts of the first page is: its definition, its
 * years, where it breaks, its edition, and its file. Then the years a
 * publisher lists without a value.
 */
export function seriesInFull({ slug, series }: { slug: string; series: readonly IndicatorHistorySeries[] }, cite: DataCite): ReactNode {
  const rows = series.map((item) => {
    const note = MEASURES.find(({ sourceId, indicator }) => sourceId === item.sourceId && indicator === item.indicator)?.key;
    return { ...item, mark: note && item.points.length > 0 ? <SourceMark notes={cite(note)} /> : null, catalog: indicatorHistoryCatalogEntry(item.sourceId, item.indicator), years: item.points.map(({ year }) => year) };
  });
  const availability = series.flatMap((item) => item.availability.map((state) => ({ ...state, indicator: item.indicator, sourceId: item.sourceId })));
  return (
    <>
      {rows.length > 0 ? (
        <Disclosure summary="What each series measures, where it breaks, and its file" meta={`${rows.length} series`}>
          <p>They are drawn on the Factbook tab, since 1990 under <IntentLink href={`/country/${slug}#evidence`}>Evidence</IntentLink>, and the longest one whole under <IntentLink href={`/country/${slug}#history`}>History</IntentLink>.</p>
          <DataTable
            caption="Definition, years, edition and file of each series"
            captionHidden
            narrow="stack"
            rows={rows}
            rowKey={({ sourceId, indicator }) => `${sourceId}:${indicator}`}
            columns={[
              { id: "series", label: "Series", cell: ({ catalog, sourceId, mark }) => <><b>{catalog?.label ?? sourceLabel(sourceId)}</b>{mark}{catalog ? <span className="data-more">{catalog.definition}</span> : null}</> },
              { id: "scale", label: "Scale", cell: ({ catalog, nativeMin, nativeMax }) => catalog?.nativeScale ?? `${nativeMin}–${nativeMax}` },
              {
                id: "years",
                label: "Years held",
                cell: ({ years, catalog }) => (
                  <>
                    {years.length > 0
                      ? `${Math.min(...years)}–${Math.max(...years)} · ${years.length} observations`
                      : "No observed values"}
                    {catalog ? <span className="data-more">{catalog.expectedCadence}</span> : null}
                  </>
                ),
              },
              {
                id: "breaks",
                label: "Breaks and comparability",
                cell: ({ years, catalog }) => {
                  const breaks = indicatorObservationBreaks(years);
                  return (
                    <>
                      {breaks.length === 0 ? "No break longer than two years" : breaks.map((gap) => `No values between ${gap.afterYear} and ${gap.beforeYear}`).join("; ")}
                      {catalog ? <span className="data-more">{catalog.comparabilityNote}</span> : null}
                    </>
                  );
                },
              },
              { id: "edition", label: "Edition", cell: ({ lineage }) => readerReleaseLabel(lineage[0]?.upstreamRelease) },
              {
                id: "file",
                label: "File",
                cell: ({ sourceId, indicator, catalog }) =>
                  sourceRights(sourceId)?.publicExport === "allowed" ? (
                    <Button href={`/api/countries/${encodeURIComponent(slug)}/indicator-history?format=csv&indicator=${encodeURIComponent(indicator)}`} variant="text" size="sm" aria-label={`${catalog?.label ?? sourceLabel(sourceId)} as CSV`}>CSV</Button>
                  ) : (
                    <>
                      Not from Civica
                      <span className="data-more"><a href="/licensing#rights-manifest">The publisher’s terms are not settled</a></span>
                    </>
                  ),
              },
            ]}
          />
        </Disclosure>
      ) : null}
      {availability.length > 0 ? (
        <Disclosure summary="Years a publisher lists without a value" meta={availability.length}>
          <ul className="data-states" aria-label="Indicator availability states">
            {availability.map((item) => (
              <li key={`${item.sourceId}-${item.indicator}-${item.year}-${item.status}`}>
                <span>
                  {indicatorHistoryCatalogEntry(item.sourceId, item.indicator)?.shortLabel ?? item.indicator}, {item.year}
                </span>
                <DataValueState status={item.status} reason={item.reason} />
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
    </>
  );
}
