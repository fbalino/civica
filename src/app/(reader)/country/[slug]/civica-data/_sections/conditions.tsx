import type { ReactNode } from "react";

import { IntentLink } from "@/components/IntentLink";
import { CivicaConditionsPanel } from "@/components/conditions/CivicaConditionsPanel";
import { Disclosure } from "@/components/editorial/Disclosure";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { StripDistribution } from "./figures";
import { formatChartValue, joinWords } from "@/lib/charts";
import { conditionsReleasePath, type ConditionsReleaseSlice } from "@/lib/conditions/public-release";
import { CONDITIONS_MEASURES } from "@/lib/conditions/reader";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { absenceInWords, conditionsFinding, editionUnrecorded } from "@/lib/country/data-findings";
import type { ConditionsWorldFigure } from "@/lib/db/queries-conditions";
import type { IndicatorWorldFigure } from "@/lib/db/queries-indicators";
import { capital } from "@/lib/text/case";
import { inSentence } from "@/lib/text/place-in-sentence";
import { STATES } from "./among";
import type { DataCite, DataNoteKey } from "./notes";

/** Who publishes each line and in what. Its name, its decimals and its cut-off are those of `/civica-conditions`, so a figure reads the same on both pages. */
const LINES: Readonly<Record<string, { said: string; /** Inside a sentence. */ word: string; note: DataNoteKey }>> = {
  gdp_growth: { said: "World Bank, % in a year", word: "GDP growth", note: "conditions-worldbank_economic" },
  inflation: { said: "World Bank, % in a year", word: "inflation", note: "conditions-worldbank_economic" },
  unemployment: { said: "World Bank, % of the labor force", word: "unemployment", note: "conditions-worldbank_economic" },
  hdi: { said: "UNDP, 0 to 1", word: "the Human Development Index", note: "undp" },
  global_peace_index: { said: "Institute for Economics & Peace, 1 to 5", word: "the Global Peace Index", note: "conditions-global_peace_index" },
};
const HDI = "undp_hdi:hdi";

type Figure = { key: string; name: string; value: number; year: number | null };

/** The year most of the states report: a few report late. */
function mainYear(figures: readonly Figure[]): number | null {
  return [...Map.groupBy(figures, ({ year }) => year)].toSorted((a, b) => b[1].length - a[1].length)[0]?.[0] ?? null;
}

/** Every state's figures by measure, those of the release and the newest Human Development Index. */
export function conditionsWorld(releaseId: string | undefined, release: readonly ConditionsWorldFigure[], indices: readonly IndicatorWorldFigure[]): Readonly<Record<string, readonly Figure[]>> {
  const own = Map.groupBy(release.filter((figure) => figure.releaseId === releaseId && figure.componentId !== "hdi"), ({ componentId }) => componentId);
  return { ...Object.fromEntries(own), hdi: indices.filter(({ measure }) => measure === HDI) };
}

/** The measures on which the country has a figure. */
export const conditionsOf = (slug: string, world: Readonly<Record<string, readonly Figure[]>>) =>
  CONDITIONS_MEASURES.filter(({ id }) => world[id]?.some(({ key }) => key === slug));

/** Figures about daily life: the country among all states, each on its own line. */
export function conditionsFigureOf({ slug, countryName, release, world }: {
  slug: string;
  countryName: string;
  release: ConditionsReleaseSlice;
  world: Readonly<Record<string, readonly Figure[]>>;
}, cite: DataCite): ReactNode {
  const place = inSentence(countryName);
  const held = conditionsOf(slug, world);
  if (held.length === 0) return null;
  const missing = CONDITIONS_MEASURES.filter((measure) => !held.includes(measure));
  const components = release.calculations.flatMap((calculation) => calculation.components);
  const lines = held.map(({ id, label, format, scale, drawTo }) => {
    const figures = world[id];
    const { said, note } = LINES[id];
    const year = mainYear(figures);
    const own = figures.find(({ key }) => key === slug)!;
    return {
      word: LINES[id].word,
      year,
      late: figures.filter((figure) => figure.year !== year),
      note,
      strip: {
        id,
        label: `${label}, ${said}`,
        provenance: <SourceMark notes={cite(note)} />,
        values: figures.map(({ key, name, value }) => ({ key, name, value })),
        format,
        drawTo,
        // A rate has no scale of its own: it runs from the lowest state to the highest.
        domain: scale ?? ([Math.min(...figures.map(({ value }) => value)), Math.max(...figures.map(({ value }) => value))] as const),
        when: own.year !== null && own.year !== year ? String(own.year) : undefined,
      },
    };
  });
  const years = [...Map.groupBy(lines.filter(({ strip }) => strip.id !== "global_peace_index"), ({ year }) => year)].map(([year, some]) => `${joinWords(some.map(({ word }) => word))} ${some.length === 1 ? "is" : "are"} of ${year}`);
  const late = lines.flatMap(({ late: some }) => some.flatMap(({ year }) => year ?? []));
  const [first, last] = [Math.min(...late), Math.max(...late)];
  const cut = held.flatMap(({ drawTo, format }) => (drawTo ? [formatChartValue(drawTo, format)] : []));
  const peace = lines.find(({ strip }) => strip.id === "global_peace_index");
  const isUndated = components.some(({ componentId, upstreamRelease }) => componentId === "global_peace_index" && editionUnrecorded(upstreamRelease));
  const [medianNote] = cite("median");
  return (
    <StripDistribution
      beside
      title={conditionsFinding(components) ?? `Economic and social conditions in ${place}`}
      description={
        <>
          <p>Each tick represents one sovereign state on the publisher’s own scale, without rescaling or composite indexing.</p>
          <p><IntentLink href={conditionsReleasePath(release.release.releaseId)}>Compare every state in this release</IntentLink></p>
        </>
      }
      selected={{ key: slug, name: countryName }}
      strips={lines.map(({ strip }) => strip)}
      population={STATES}
      notes={
        <>
          <p>
            {years.length > 0 ? `${capital(years.join("; "))}. ` : null}
            {late.length > 0 ? `${late.length === 1 ? "One tick is" : `${late.length} ticks are`} of ${first === last ? first : `${first} to ${last}`}, from states that report late.` : null}
          </p>
          {peace ? <p>On the Global Peace Index a lower figure means more peaceful.{isUndated ? " The release does not record which edition of it is held." : null}</p> : null}
          {missing.length > 0 ? <p>Not on record for {place}: {joinWords(missing.map(({ id }) => LINES[id].word))}.</p> : null}
        </>
      }
      about={
        <>
          <p>Percentage indicators span from the lowest to the highest observed state{cut.length > 0 ? `, capped at ${joinWords(cut)} so extreme outliers do not compress the rest of the distribution` : ""}, whereas bounded indices are drawn across their full theoretical scale.</p>
          <p>{medianNote.name}</p>
        </>
      }
      source={<SourceLine notes={cite(...new Set(lines.map(({ note }) => note)), "median")} showCalculations={false} />}
    />
  );
}

/** What the release itself holds about the country, with its checks and Civica's own positions. */
export function conditionsInFull({ jurisdictionId, release }: { jurisdictionId: string; release: ConditionsReleaseSlice }): ReactNode {
  const calculations = release.calculations
    .filter((calculation) => calculation.jurisdictionId === jurisdictionId)
    .map((calculation) => ({
      ...calculation,
      scoreSourceName: calculation.scoreSourceName?.replace(" — ", ", ") ?? null,
      components: calculation.components.map((component) => ({ ...component, sourceName: component.sourceName?.replace(" — ", ", ") ?? null, valueStatusReason: absenceInWords(component.valueStatusReason) })),
    }));
  const hdi = calculations.flatMap(({ components }) => components).find(({ componentId, nativeValue }) => componentId === "hdi" && nativeValue !== null);
  return (
    <Disclosure summary="How Civica checks these figures, and the positions it works out from them">
      {hdi ? (
        <p>
          This release never changes. Its Human Development Index, {conditionsFigure(hdi.nativeValue as number, hdi.nativeUnit).figure}, can differ from the newer one drawn above
          {editionUnrecorded(hdi.upstreamRelease) ? ", and the release does not record which edition it came from" : ""}.
        </p>
      ) : null}
      <CivicaConditionsPanel jurisdictionId={jurisdictionId} release={{ ...release, calculations }} showHeading={false} />
    </Disclosure>
  );
}
