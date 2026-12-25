import { COUNTRIES_WITH_BORROWED_YEARS } from "@/lib/indicators/borrowed-years";
import { IntentLink } from "@/components/IntentLink";
import type { ReactNode } from "react";

import { Unfold } from "@/components/almanac/Unfold";
import { IndicatorPanels } from "./figures";
import { CountrySection } from "@/components/country/CountrySection";
import { FigureSection } from "@/components/editorial/FigureSection";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { joinWords } from "@/lib/charts";
import { latestValues, longView, MEASURES, tenYearFinding, type MeasureSeries } from "@/lib/country/evidence";
import type { Cite } from "./notes";

/** Most of the five start after this; the long view is under History. */
const FROM = 1990;

export function evidenceSection({ name, slug, series, intervalYear }: { name: string; slug: string; series: readonly MeasureSeries[]; intervalYear: number | null }, cite: Cite): ReactNode {
  const recent = series.map((each) => ({ ...each, values: each.values.filter(({ year }) => year >= FROM) })).filter(({ values }) => values.some(({ value }) => value !== null));
  const missing = MEASURES.filter(({ key }) => !series.some((each) => each.key === key));
  const ended = series.filter(({ key }) => !recent.some((each) => each.key === key));
  if (recent.length === 0) {
    return <CountrySection id="evidence" title="Evidence" absent={<>None of the five governance measures Civica holds covers {name} today. That is the scope of those publishers, and says nothing about the place.</>} />;
  }
  const finding = tenYearFinding(recent);
  const bars = recent.filter(({ values }) => values.some(({ low }) => low !== undefined));
  const revised = bars.filter(({ intervalOfOtherEdition }) => intervalOfOtherEdition);
  const last = Math.max(...recent.flatMap(({ values }) => values.map(({ year }) => year)));
  return (
    <CountrySection id="evidence" title="Evidence" more={<IntentLink href={`/country/${slug}/civica-data#rankings`}>{name} among all states</IntentLink>}>
      <IndicatorPanels
        beside
        title={finding?.title ?? "What five publishers measure"}
        description={
          <>
            <p>Latest: {latestValues(recent)}.{finding ? <SourceMark notes={cite("decade")} /> : null}</p>
            <p>{finding?.rest ? `${finding.rest} ` : null}Each publisher uses its own scale, drawn whole. Civica does not combine them.</p>
          </>
        }
        countries={[{ key: slug, label: name }]}
        years={[FROM, last]}
        panels={recent.map(({ key, measure, publisher, reading, format, range, values }) => ({
          id: key,
          measure,
          publisher,
          reading,
          format,
          range,
          provenance: <SourceMark notes={cite(key)} />,
          values: { [slug]: values },
        }))}
        source={<SourceLine notes={cite(...recent.map(({ key }) => key), ...(finding ? (["decade"] as const) : []))} />}
        notes={
          <p>
            {bars.length > 0 ? `The bar at ${intervalYear} is the interval the publisher gives for that year: ${joinWords(bars.map(({ publisher }) => publisher))}.` : null}
            {revised.length > 0 ? ` ${joinWords(revised.map(({ publisher }) => publisher))} published it with an earlier edition than the line.` : null}
            {missing.length > 0 ? ` Not on record for ${name}: ${joinWords(missing.map(({ measure, publisher }) => `${measure} (${publisher})`))}.` : null}
            {" "}<IntentLink href={`/country/${slug}/civica-data#downloads`}>What each series covers, where it breaks, and its file</IntentLink>.
            {ended.map(({ key, publisher, values }) => ` ${publisher}’s series ends in ${values.at(-1)!.year}.${key === "vdem" && ended.some((each) => each.key === "vdem" && longView(each)) ? " It is under History." : ""}`).join("")}
          </p>
        }
      />
    </CountrySection>
  );
}

/** "the Gaza Strip and the West Bank", each a link. */
export const PlaceLinks = ({ places }: { places: readonly { href: string; label: string }[] }) =>
  places.map(({ href, label }, i) => <span key={href}>{i > 0 ? (i === places.length - 1 ? " and " : ", ") : null}<IntentLink href={href}>{label}</IntentLink></span>);

/** The year of the first date in the Factbook's line on independence. */
const yearOf = (independence: string | null) => Number(independence?.match(/\b(1[0-9]{3}|20\d\d)\b/)?.[1] ?? NaN);

export function historySection({ name, slug, iso3, series, background, independence, related }: {
  name: string;
  slug: string;
  iso3: string | null;
  series: readonly MeasureSeries[];
  background: string | null;
  independence: string | null;
  /** Other pages where the Factbook tells the history of parts of this place. */
  related: readonly { href: string; label: string }[];
}, cite: Cite): ReactNode {
  const long = series.find(({ key }) => key === "vdem");
  const ended = long !== undefined && !long.values.some(({ year, value }) => year >= FROM && value !== null);
  const view = long ? longView(long) : null;
  const paragraphs = background?.split("\n").filter(Boolean) ?? [];
  const elsewhere = related.length > 0 ? <>The Factbook has separate entries for <PlaceLinks places={related} />.</> : null;
  const start = yearOf(independence);
  return (
    <CountrySection id="history" title="History" absent={!view && paragraphs.length === 0 ? <>No source on record tells the history of {name}.{elsewhere ? <> {elsewhere}</> : null}</> : undefined}>
      {long && view ? (
        <IndicatorPanels
          beside
          title={view.finding}
          description={
            <>
              <p>V-Dem’s Liberal Democracy Index from {view.from} to {view.to}, on its full scale. The line breaks where a year has no value.{iso3 && COUNTRIES_WITH_BORROWED_YEARS.includes(iso3) ? ` The file also gives ${name} the values of a state it once belonged to; those years are left out.` : null}<SourceMark notes={cite("vdem", ...(view.named ? (["extremes"] as const) : []))} /></p>
              {ended && view.to < start ? <p>The series ends before {start}, the year the Factbook gives for independence. It describes an earlier state on this ground, not {name} as it is today.</p> : ended ? <p>V-Dem gives no value after {view.to}, so the line says nothing of {name} today.</p> : null}
              {elsewhere ? <p>{elsewhere}</p> : null}
            </>
          }
          countries={[{ key: slug, label: name }]}
          panels={[{ id: "long", measure: long.measure, publisher: long.publisher, reading: long.reading, format: long.format, range: long.range, values: { [slug]: long.values } }]}
          source={<SourceLine notes={cite("vdem", ...(view.named ? (["extremes"] as const) : []))} />}
        />
      ) : null}
      {paragraphs.length > 0 ? (
        <FigureSection id="overview" title="Background" notes={<p>As the CIA World Factbook tells it.</p>} source={<SourceLine notes={cite("cia")} />}>
          <Unfold when="narrow" closedLabel="Read the background" openLabel="Fold the background">
            <div className="country-prose" id="overview--background">{paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>
          </Unfold>
        </FigureSection>
      ) : null}
    </CountrySection>
  );
}
