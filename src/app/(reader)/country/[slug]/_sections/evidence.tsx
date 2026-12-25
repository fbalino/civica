import Link from "next/link";
import type { ReactNode } from "react";

import { Unfold } from "@/components/almanac/Unfold";
import { IndicatorPanels } from "@/components/charts/time";
import { CountrySection } from "@/components/country/CountrySection";
import { FigureSection } from "@/components/editorial/FigureSection";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { joinWords } from "@/lib/charts";
import { extremes, latestValues, MEASURES, tenYearFinding, type MeasureSeries } from "@/lib/country/evidence";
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
    <CountrySection id="evidence" title="Evidence" more={<Link href={`/country/${slug}/civica-data#governance-evidence`}>More measures and downloads</Link>}>
      <IndicatorPanels
        beside
        title={finding ?? "What five publishers measure"}
        description={
          <>
            <p>Latest: {latestValues(recent)}.{finding ? <SourceMark notes={cite("decade")} /> : null}</p>
            <p>Each publisher uses its own scale, drawn whole. Civica does not combine them.</p>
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
            {ended.map(({ key, publisher, values }) => ` ${publisher}’s series ends in ${values.at(-1)!.year}.${key === "vdem" ? " It is under History." : ""}`).join("")}
          </p>
        }
      />
    </CountrySection>
  );
}

export function historySection({ name, slug, series, background }: { name: string; slug: string; series: readonly MeasureSeries[]; background: string | null }, cite: Cite): ReactNode {
  const long = series.find(({ key }) => key === "vdem");
  const span = long ? extremes(long) : null;
  const paragraphs = background?.split("\n").filter(Boolean) ?? [];
  return (
    <CountrySection id="history" title="History" absent={!span && paragraphs.length === 0 ? <>No source on record tells the history of {name}.</> : undefined}>
      {long && span ? (
        <IndicatorPanels
          beside
          title={span.finding}
          description={<p>V-Dem’s Liberal Democracy Index from {span.from} to {span.to}, on its full scale. The line breaks where a year has no value.<SourceMark notes={cite("vdem", "extremes")} /></p>}
          countries={[{ key: slug, label: name }]}
          panels={[{ id: "long", measure: long.measure, publisher: long.publisher, reading: long.reading, format: long.format, range: long.range, values: { [slug]: long.values.map(({ year, value }) => ({ year, value })) } }]}
          source={<SourceLine notes={cite("vdem", "extremes")} />}
        />
      ) : null}
      {paragraphs.length > 0 ? (
        <FigureSection id="overview" title="Background" notes={<p>As the CIA World Factbook tells it.</p>} source={<SourceLine notes={cite("cia")} />}>
          <Unfold when="phone" closedLabel="Read the background" openLabel="Fold the background">
            <div className="country-prose" id="overview--background">{paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>
          </Unfold>
        </FigureSection>
      ) : null}
    </CountrySection>
  );
}
