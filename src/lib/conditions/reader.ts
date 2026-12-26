/**
 * One stored Conditions release as its page shows it: measure by measure and
 * country by country, in the publishers' own units. Nothing here combines
 * measures or adds a value.
 */
import type { CoverageMatrixProps } from "@/components/charts/world/CoverageMatrix";
import type { ChartRamp } from "@/lib/charts/palette";
import { formatChartValue, type ValueFormat } from "@/lib/charts/format";
import { joinWords } from "@/lib/charts/words";
import { lowerFirst } from "@/lib/text/case";
import type { ConditionsPublicCalculation, ConditionsPublicComponent, ConditionsPublicRelease } from "./public-release";

export interface ConditionsMeasure {
  /** The stored component id. */
  id: string;
  label: string;
  /** Heads the axis: the figure with its unit. */
  axis: string;
  /** What it says, for someone who has never met it. */
  about: string;
  format: ValueFormat;
  /** The publisher's full scale, for an index that has one. */
  scale?: readonly [low: number, high: number];
  /** Values above this are named under the chart and not drawn. */
  drawTo?: number;
  /** Color ramp role: diverging around zero for growth and inflation, sequential otherwise. */
  ramp: ChartRamp;
  /** Center value when `ramp === "diverging"`. */
  center?: number;
  /** The finding, from the middle value and the two ends. */
  finding: (middle: string, low: string, high: string) => string;
}

export const CONDITIONS_MEASURES: readonly ConditionsMeasure[] = [
  {
    id: "gdp_growth",
    label: "GDP growth",
    axis: "Change in GDP in a year, %",
    about: "Annual percentage change in economic output after adjusting for inflation.",
    format: { digits: 1, unit: "%" },
    drawTo: 20,
    ramp: "diverging",
    center: 0,
    finding: (middle) => `Median GDP growth is ${middle}`,
  },
  {
    id: "inflation",
    label: "Inflation",
    axis: "Change in consumer prices in a year, %",
    about: "Annual percentage change in consumer prices.",
    format: { digits: 1, unit: "%" },
    drawTo: 40,
    ramp: "diverging",
    center: 0,
    finding: (middle) => `Median inflation is ${middle}`,
  },
  {
    id: "unemployment",
    label: "Unemployment",
    axis: "People without work who are looking for it, % of the labor force",
    about: "Modeled by the International Labour Organization so countries can be compared.",
    format: { digits: 1, unit: "%" },
    ramp: "sequential",
    finding: (middle) => `Median unemployment is ${middle}`,
  },
  {
    id: "hdi",
    label: "Human Development Index",
    axis: "Human Development Index, 0 to 1",
    about: "The United Nations Development Programme combines life expectancy, schooling, and income per person. Higher values mean more of them.",
    format: { digits: 3 },
    scale: [0, 1],
    ramp: "sequential",
    finding: (_, low, high) => `Human development ranges from ${low} to ${high}`,
  },
  {
    id: "global_peace_index",
    label: "Global Peace Index",
    axis: "Global Peace Index, 1 to 5",
    about: "The Institute for Economics & Peace scores conflict, safety, and militarization. Lower values mean more peaceful.",
    format: { digits: 3 },
    scale: [1, 5],
    ramp: "sequential",
    finding: (_, low, high) => `The Global Peace Index ranges from ${low} to ${high}`,
  },
];

export interface ReleaseCountry {
  slug: string;
  name: string;
  /** By component id. */
  components: Readonly<Record<string, ConditionsPublicComponent>>;
  /** By dimension. */
  calculations: Readonly<Partial<Record<ConditionsPublicCalculation["dimension"], ConditionsPublicCalculation>>>;
}

/** Every country with a calculation in the release, in alphabetical order. */
export function releaseCountries({ calculations }: Pick<ConditionsPublicRelease, "calculations">): ReleaseCountry[] {
  return [...Map.groupBy(calculations, ({ countrySlug }) => countrySlug)].map(([slug, own]) => ({
    slug,
    name: own[0].countryName,
    components: Object.fromEntries(own.flatMap(({ components }) => components.map((component) => [component.componentId, component]))),
    calculations: Object.fromEntries(own.map((calculation) => [calculation.dimension, calculation])),
  }));
}

export interface MeasuredReleaseCountry {
  key: string;
  name: string;
  value: number;
  year: number | null;
  /** The year is the one the release filed the figure under. */
  filed: boolean;
}

/** The countries the publisher has a figure for. */
export const heldFigures = (countries: readonly ReleaseCountry[], id: string): MeasuredReleaseCountry[] =>
  countries.flatMap(({ slug, name, components }) => {
    const component = components[id];
    return component && component.nativeValue !== null ? [{ key: slug, name, value: component.nativeValue, year: component.referenceYear, filed: isFiled(component) }] : [];
  });

/**
 * Rows copied from an earlier store carry no edition of their own, only the
 * quarter they were filed under ("undp_hdi release represented by 2023-Q4").
 * Their stored year is that quarter's, which may not be the year the publisher
 * measured, so the pages call it what it is.
 */
const FILED_UNDER = /^\w+ release represented by (\d{4})-Q\d$/;
export const isFiled = ({ upstreamRelease }: Pick<ConditionsPublicComponent, "upstreamRelease">): boolean => FILED_UNDER.test(upstreamRelease ?? "");

/** Beside a figure: "2024", or "filed under 2023". Null where there is no year. */
export const yearInWords = (component: Pick<ConditionsPublicComponent, "upstreamRelease" | "referenceYear">): string | null =>
  component.referenceYear === null ? null : isFiled(component) ? `filed under ${component.referenceYear}` : String(component.referenceYear);

/** The year in words that every figure of a measure shares, to be said once over a column. */
export function sharedYear(countries: readonly ReleaseCountry[], id: string): string | null {
  const years = new Set(countries.flatMap(({ components }) => (components[id] && components[id].nativeValue !== null ? [yearInWords(components[id])] : [])));
  return years.size === 1 ? [...years][0] : null;
}

/** Said wherever this release's human development figures can be seen beside newer ones. */
export const EARLIER_HDI_EDITION =
  "The human development figures come from an earlier UNDP edition than the ones on Civica’s rankings and history charts. UNDP works out every year anew in each edition, so the two do not match.";

/** "2024 for 171 countries, 2023 for 4": the years are part of the figures. */
export function yearsHeld(figures: readonly MeasuredReleaseCountry[]): string {
  if (figures.length > 0 && figures.every(({ filed }) => filed)) return `The release files all of them under ${figures[0].year} and does not name their edition.`;
  const years = [...Map.groupBy(figures, ({ year }) => year)].sort((a, b) => b[1].length - a[1].length || (b[0] ?? 0) - (a[0] ?? 0));
  if (years.length === 1) return `All figures are for ${years[0][0] ?? "a year that is not recorded"}.`;
  return `The figures are for ${joinWords(years.map(([year, held], i) => `${year ?? "a year that is not recorded"} in ${held.length}${i === 0 ? " countries" : ""}`))}.`;
}

/** Under this share of the states a finding says how few it speaks for. */
const SPEAKS_FOR_ALL = 0.75;

export function measureFinding(measure: ConditionsMeasure, figures: readonly MeasuredReleaseCountry[], states: number): string {
  if (figures.length === 0) return `${measure.label}: no figures in this release`;
  const sorted = [...figures].sort((a, b) => a.value - b.value);
  const print = (value: number) => formatChartValue(value, measure.format);
  // The same middle the chart draws: between the two middle figures when their number is even.
  const half = (sorted.length - 1) / 2;
  const middle = (sorted[Math.floor(half)].value + sorted[Math.ceil(half)].value) / 2;
  const end = (at: MeasuredReleaseCountry) => `${print(at.value)} in ${at.name}`;
  const finding = measure.finding(print(middle), end(sorted[0]), end(sorted[sorted.length - 1]));
  if (figures.length >= states * SPEAKS_FOR_ALL) return finding;
  return `Among the ${figures.length} of ${states} states with a figure, ${lowerFirst(finding)}`;
}

/** The stored note of an edition, without the pipeline's shorthand. The checksum keeps enough to find the file. */
export function editionInWords(stored: string): string {
  const filed = FILED_UNDER.exec(stored);
  if (filed) return `Not recorded; filed under ${filed[1]}`;
  return stored.replace(/(\d{4}):(\d{4})/, "$1 to $2").replace(/; capture ([0-9a-f]{12})[0-9a-f]*/, ", file checksum $1");
}

/** A publisher's own series code, such as FP.CPI.TOTL.ZG. An index that is one series has none. */
export const seriesCode = (indicatorId: string): string | null => (/^[A-Z]+(\.[A-Z0-9]+)+$/.test(indicatorId) ? indicatorId : null);

const UNPLACED = "Not placed";
/** For the heads of narrow columns. */
const SHORT: Readonly<Record<string, string>> = { "North America": "N. Am.", "South America": "S. Am.", Oceania: "Oc." };

/**
 * How many countries of the release have no figure, by continent and measure.
 * The size of a continent is the number of its countries in the release, never
 * a count of the world.
 */
export function releaseGaps(
  countries: readonly ReleaseCountry[],
  continents: Readonly<Record<string, string | null>>,
): Pick<CoverageMatrixProps, "groups" | "fields"> {
  const groups = [...Map.groupBy(countries, ({ slug }) => continents[slug] ?? UNPLACED)].sort(([a], [b]) => Number(a === UNPLACED) - Number(b === UNPLACED) || a.localeCompare(b));
  return {
    fields: CONDITIONS_MEASURES.map(({ id, label }) => ({ id, label })),
    groups: groups.map(([label, members]) => ({
      id: label.toLowerCase().replaceAll(" ", "-"),
      label,
      short: SHORT[label],
      size: members.length,
      held: Object.fromEntries(CONDITIONS_MEASURES.map(({ id }) => [id, heldFigures(members, id).length])),
    })),
  };
}
