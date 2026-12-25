/**
 * One stored Conditions release as its page shows it: measure by measure and
 * country by country, in the publishers' own units. Nothing here combines
 * measures or adds a value.
 */
import type { CoverageMatrixProps } from "@/components/charts/world/CoverageMatrix";
import { formatChartValue, type ValueFormat } from "@/lib/charts/format";
import { joinWords } from "@/lib/charts/words";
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
  /** The finding, from the middle value and the two ends. */
  finding: (middle: string, low: string, high: string) => string;
}

export const CONDITIONS_MEASURES: readonly ConditionsMeasure[] = [
  {
    id: "gdp_growth",
    label: "GDP growth",
    axis: "Change in GDP in a year, %",
    about: "How much more, or less, the economy produced than the year before, after taking out price rises.",
    format: { digits: 1, unit: "%" },
    drawTo: 20,
    finding: (middle) => `Half of the economies grew by ${middle} or more in a year`,
  },
  {
    id: "inflation",
    label: "Inflation",
    axis: "Change in consumer prices in a year, %",
    about: "How much more, or less, households paid for the same things than the year before.",
    format: { digits: 1, unit: "%" },
    drawTo: 40,
    finding: (middle) => `In half of the countries prices rose by ${middle} or less`,
  },
  {
    id: "unemployment",
    label: "Unemployment",
    axis: "People without work who are looking for it, % of the labor force",
    about: "The International Labour Organization models these rates, so that countries can be compared.",
    format: { digits: 1, unit: "%" },
    finding: (middle) => `In half of the countries ${middle} of the labor force or less is out of work`,
  },
  {
    id: "hdi",
    label: "Human Development Index",
    axis: "Human Development Index, 0 to 1",
    about: "The United Nations Development Programme combines life expectancy, schooling, and income per person. Higher means more of them.",
    format: { digits: 3 },
    scale: [0, 1],
    finding: (_, low, high) => `Human development runs from ${low} to ${high}`,
  },
  {
    id: "global_peace_index",
    label: "Global Peace Index",
    axis: "Global Peace Index, 1 to 5",
    about: "The Institute for Economics & Peace scores conflict, safety, and militarization. Lower means more peaceful.",
    format: { digits: 2 },
    scale: [1, 5],
    finding: (_, low, high) => `The peace index runs from ${low} to ${high}, and lower is more peaceful`,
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
}

/** The countries the publisher has a figure for. */
export const heldFigures = (countries: readonly ReleaseCountry[], id: string): MeasuredReleaseCountry[] =>
  countries.flatMap(({ slug, name, components }) => {
    const component = components[id];
    return component && component.nativeValue !== null ? [{ key: slug, name, value: component.nativeValue, year: component.referenceYear }] : [];
  });

/** "2024 for 171 countries, 2023 for 4": the years are part of the figures. */
export function yearsHeld(figures: readonly MeasuredReleaseCountry[]): string {
  const years = [...Map.groupBy(figures, ({ year }) => year)].sort((a, b) => b[1].length - a[1].length || (b[0] ?? 0) - (a[0] ?? 0));
  if (years.length === 1) return `All figures are for ${years[0][0] ?? "a year that is not recorded"}.`;
  return `The figures are for ${joinWords(years.map(([year, held], i) => `${year ?? "a year that is not recorded"} in ${held.length}${i === 0 ? " countries" : ""}`))}.`;
}

export function measureFinding(measure: ConditionsMeasure, figures: readonly MeasuredReleaseCountry[]): string {
  if (figures.length === 0) return `${measure.label}: no figures in this release`;
  const sorted = [...figures].sort((a, b) => a.value - b.value);
  const print = (value: number) => formatChartValue(value, measure.format);
  const middle = sorted[Math.ceil(sorted.length / 2) - 1].value;
  const end = (at: MeasuredReleaseCountry) => `${print(at.value)} in ${at.name}`;
  return measure.finding(print(middle), end(sorted[0]), end(sorted[sorted.length - 1]));
}

/** The stored note of an edition, without the pipeline's shorthand. The checksum keeps enough to find the file. */
export function editionInWords(stored: string): string {
  const quarter = /^\w+ release represented by (\d{4})-Q(\d)$/.exec(stored);
  if (quarter) return `The edition current in quarter ${quarter[2]} of ${quarter[1]}`;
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
