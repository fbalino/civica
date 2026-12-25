import {
  getIndicatorHistoryForCountry,
  type IndicatorHistorySeries,
} from "@/lib/db/queries-indicators";
import { getAllSources } from "@/lib/db/queries-sources";
import { IndicatorPanels } from "@/components/charts/time";
import { SourceDot } from "@/components/SourceDot";
import { DataValueState } from "@/components/DataValueState";
import { Button } from "@/components/editorial/Button";
import { Table } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { joinWords } from "@/lib/charts";
import { latestValues, longView, measureSeries, tenYearFinding, MEASURES } from "@/lib/country/evidence";
import { sourceLabel } from "@/lib/data/sources";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import {
  indicatorHistoryCatalogEntry,
  indicatorObservationBreaks,
  readThroughWords,
} from "@/lib/indicators/history-catalog";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { sourceRights } from "@/lib/rights/manifest";
import type { GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";
import { inSentence } from "@/lib/text/place-in-sentence";

/** Four of the five series start after this; the long one has a figure of its own. */
const FROM = 1990;

/**
 * How the published measures have moved: each publisher's series on its own
 * full scale, then the longest one whole, then what each series is, where it
 * breaks, and what may be downloaded.
 */
export async function CountryTrendSection({
  slug,
  countryName = "This country",
  initialSeries,
  initialSources,
  evidence = null,
}: {
  slug: string;
  countryName?: string;
  /** Null when the read failed, which is not the same as no history. */
  initialSeries?: IndicatorHistorySeries[] | null;
  initialSources?: Awaited<ReturnType<typeof getAllSources>>;
  /** The one year with the publishers' own ranges, from the evidence release. */
  evidence?: { year: number; rows: readonly GovernanceEvidenceRow[] } | null;
}) {
  const unavailable = (
    <Notice tone="warning">
      Indicator history is temporarily unavailable. That does not mean that no
      history exists.
    </Notice>
  );
  if (initialSeries === null) return unavailable;
  let series: IndicatorHistorySeries[];
  if (initialSeries !== undefined) {
    series = initialSeries;
  } else {
    try {
      series = await getIndicatorHistoryForCountry(slug);
    } catch (error) {
      // A failed read aborts the cached render (PLT-033).
      rethrowDatabaseFailure(error);
      return unavailable;
    }
  }

  let readOn = new Map<string, string | null>();
  try {
    const sources = initialSources ?? (await getAllSources());
    readOn = new Map(sources.map((source) => [source.id, source.lastSyncAt?.toISOString() ?? null]));
  } catch (error) {
    // A failed read aborts the cached render (PLT-033).
    rethrowDatabaseFailure(error);
    // The observations remain usable. SourceDot renders an explicit unknown
    // retrieval state when source freshness cannot be loaded.
  }

  const availability = series.flatMap((item) =>
    item.availability.map((state) => ({ ...state, indicator: item.indicator, sourceId: item.sourceId })),
  );
  const measures = measureSeries(series, evidence);
  if (measures.length === 0 && availability.length === 0) {
    return (
      <EmptyState title={`No published series on record covers ${inSentence(countryName)}.`}>
        <p>That is the scope of the publishers. It does not mean that nothing changed.</p>
      </EmptyState>
    );
  }

  const place = inSentence(countryName);
  const countries = [{ key: slug, label: countryName }];
  const dotOf = (key: string) => {
    const sourceId = MEASURES.find((measure) => measure.key === key)?.sourceId ?? key;
    return <SourceDot source={sourceId} retrievedAt={readOn.get(sourceId) ?? null} />;
  };
  const recent = measures
    .map((measure) => ({ ...measure, values: measure.values.filter(({ year }) => year >= FROM) }))
    .filter(({ values }) => values.some(({ value }) => value !== null));
  const missing = MEASURES.filter(({ key }) => !recent.some((measure) => measure.key === key));
  const revised = recent.filter(({ intervalOfOtherEdition }) => intervalOfOtherEdition);
  // A range the evidence release prints beside a figure that this edition has since moved away from.
  const apart = recent.filter(({ key, values }) => {
    const { sourceId, indicator } = MEASURES.find((measure) => measure.key === key)!;
    const row = evidence?.rows.find((each) => each.sourceId === sourceId && each.indicatorId === indicator);
    return row?.uncertaintyLower != null && values.some(({ year, value, low }) => year === evidence?.year && value !== null && low === undefined);
  });
  const long = measures.find(({ key }) => key === "vdem");
  const span = long ? longView(long) : null;
  const finding = tenYearFinding(recent);
  const downloadable = series.some((item) => sourceRights(item.sourceId)?.publicExport === "allowed");

  return (
    <>
      {recent.length > 0 ? (
        <IndicatorPanels
          beside
          title={finding?.title ?? `What five publishers have recorded about ${place}`}
          description={
            <>
              <p>Latest: {latestValues(recent)}.{finding?.rest ? ` ${finding.rest}` : null}</p>
              <p>Each publisher&rsquo;s series on its own whole scale, since {FROM}. Nothing is rescaled or joined across a year without a value.</p>
              <p>Every value is from the edition named below. Publishers revise earlier years, so an older edition may print another figure.</p>
            </>
          }
          countries={countries}
          panels={recent.map(({ key, measure, publisher, reading, format, range, values }) => ({
            id: key, measure, publisher, reading, format, range,
            // The World Bank measured every second year until 2002.
            cadence: key === "wgi" ? 2 : 1,
            provenance: dotOf(key),
            values: { [slug]: values },
          }))}
          source={`${joinWords(recent.map(({ publisher }) => publisher))}.${recent.some(({ key }) => key !== "wgi") ? " All but the World Bank’s are read through Our World in Data." : ""} Civica compared the first and the last of ten years.`}
          notes={
            revised.length + apart.length + missing.length > 0 ? (
              <>
                {revised.length > 0 ? <p>The interval for {joinWords(revised.map(({ measure }) => measure))} comes from an earlier edition than its line.</p> : null}
                {apart.length > 0 ? <p>{joinWords(apart.map(({ publisher }) => publisher))} gives a range for {evidence?.year} around the figure of an earlier edition, under <a href="#governance-evidence">Governance evidence</a>.</p> : null}
                {missing.length > 0 ? <p>Not on record for {place}: {joinWords(missing.map(({ measure, publisher }) => `${measure} (${publisher})`))}.</p> : null}
              </>
            ) : undefined
          }
        />
      ) : null}

      {long && span ? (
        <IndicatorPanels
          beside
          title={span.finding}
          description={<p>The whole of V-Dem&rsquo;s Liberal Democracy Index for {place}, from {span.from} to {span.to}. The line breaks where a year has no value.</p>}
          countries={countries}
          panels={[{ id: "long", measure: long.measure, publisher: long.publisher, reading: long.reading, format: long.format, range: long.range, provenance: dotOf("vdem"), values: { [slug]: long.values } }]}
          source={`V-Dem Institute${readThroughWords("vdem")}.${span.named ? " Civica found the lowest and the highest year." : ""}`}
        />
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

      <Disclosure summary="What each series measures, where it breaks, and its download" meta={`${series.length} series`}>
        <Table className="data-series" aria-label="Indicator history definitions and provenance">
          <thead>
            <tr>
              <th>Series</th>
              <th>Scale</th>
              <th>Years held</th>
              <th>Breaks and comparability</th>
              <th>Edition</th>
              <th>Download</th>
            </tr>
          </thead>
          <tbody>
            {series.map((item) => {
              const catalog = indicatorHistoryCatalogEntry(item.sourceId, item.indicator);
              const lineage = item.lineage[0] ?? null;
              const years = item.points.map((point) => point.year);
              const breaks = indicatorObservationBreaks(years);
              return (
                <tr key={`${item.sourceId}:${item.indicator}`}>
                  <th scope="row">
                    {catalog?.label ?? sourceLabel(item.sourceId)} <SourceDot source={item.sourceId} retrievedAt={readOn.get(item.sourceId) ?? null} />
                    {catalog ? <small>{catalog.definition}</small> : null}
                  </th>
                  <td>
                    {catalog?.nativeScale ?? `${item.nativeMin}–${item.nativeMax}`}
                  </td>
                  <td>
                    {years.length > 0
                      ? `${Math.min(...years)}–${Math.max(...years)} · ${years.length} observations`
                      : "No observed values"}
                    {catalog ? <small>{catalog.expectedCadence}</small> : null}
                  </td>
                  <td>
                    {breaks.length === 0
                      ? "No break longer than two years"
                      : breaks.map((gap) => `No values between ${gap.afterYear} and ${gap.beforeYear}`).join("; ")}
                    {catalog ? <small>{catalog.comparabilityNote}</small> : null}
                  </td>
                  <td>{readerReleaseLabel(lineage?.upstreamRelease)}</td>
                  <td>
                    {sourceRights(item.sourceId)?.publicExport === "allowed" ? (
                      <Button
                        href={`/api/countries/${encodeURIComponent(slug)}/indicator-history?format=csv&indicator=${encodeURIComponent(item.indicator)}`}
                        variant="text"
                        size="sm"
                      >
                        CSV
                      </Button>
                    ) : (
                      <>
                        Not from Civica
                        <small><a href="/licensing#rights-manifest">The publisher&rsquo;s terms are not settled</a></small>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        {downloadable ? (
          <p>
            <Button href={`/api/countries/${encodeURIComponent(slug)}/indicator-history?format=csv`} variant="secondary" size="sm">
              Download every series Civica may pass on
            </Button>
          </p>
        ) : null}
      </Disclosure>
    </>
  );
}
