/**
 * The sentences a country's data page is headed by. Each is worked out from
 * the figures under it, says no more than they do, and passes no judgment:
 * "higher", "lower", "covers", never "better".
 */
import { formatChartValue, joinWords } from "@/lib/charts";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { inSentence } from "@/lib/text/place-in-sentence";

const NUMBERS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const inWords = (count: number) => NUMBERS[count] ?? String(count);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface Interval {
  /** With its article: "The World Bank". */
  publisher: string;
  /** As it reads in a sentence: "the Liberal Democracy Index", "Voice and Accountability". */
  measure: string;
  value: number;
  low: number;
  high: number;
  digits?: number;
}

/** "V-Dem puts the Liberal Democracy Index at 0.792, somewhere from 0.746 to 0.843". */
export function intervalFinding(measures: readonly Interval[]): string | null {
  const [first] = measures;
  if (!first) return null;
  const print = (value: number) => formatChartValue(value, { digits: first.digits });
  return `${first.publisher} puts ${first.measure} at ${print(first.value)}, somewhere from ${print(first.low)} to ${print(first.high)}`;
}

/**
 * Where a country's figures stand against the middle one, counted over the
 * measures that have it. The page names the country; the sentence need not.
 */
export function medianFinding(measures: readonly { own: number | null; values: readonly number[] }[]): string | null {
  const read = measures.flatMap(({ own, values }) => {
    if (own === null || values.length === 0) return [];
    const sorted = [...values].sort((a, b) => a - b);
    const half = sorted.length / 2;
    const median = (sorted[Math.ceil(half) - 1] + sorted[Math.floor(half)]) / 2;
    return [Math.sign(own - median)];
  });
  if (read.length === 0) return null;
  const above = read.filter((side) => side > 0).length;
  const below = read.filter((side) => side < 0).length;
  const same = read.length - above - below;
  const all = read.length;
  if (all === 1) return `${above ? "Higher than" : below ? "Lower than" : "The same as"} the median state on the one measure that covers it`;
  if (above === all || below === all) return `${above ? "Higher" : "Lower"} than the median state on ${all === 2 ? "both" : `all ${inWords(all)}`} measures`;
  const parts = [above > 0 ? `higher on ${inWords(above)}` : null, below > 0 ? `lower on ${inWords(below)}` : null, same > 0 ? `the same on ${inWords(same)}` : null].filter((part) => part !== null);
  return `Against the median state: ${joinWords(parts)}`;
}

interface Component {
  componentId: string;
  nativeValue: number | null;
  nativeUnit: string;
  referenceYear: number | null;
}

/** "The economy shrank 0.5% in 2024, and prices rose 2.26%". Null when neither is known. */
export function conditionsFinding(components: readonly Component[]): string | null {
  const read = (id: string) => components.find(({ componentId, nativeValue }) => componentId === id && nativeValue !== null);
  const say = (component: Component, up: string, down: string, still: string) => {
    const value = component.nativeValue as number;
    return value === 0 ? still : `${value > 0 ? up : down} ${conditionsFigure(Math.abs(value), component.nativeUnit).figure}`;
  };
  const [growth, inflation] = [read("gdp_growth"), read("inflation")];
  const economy = growth && `the economy ${say(growth, "grew", "shrank", "did not grow")}`;
  const prices = inflation && `prices ${say(inflation, "rose", "fell", "did not change")}`;
  const inYear = (component: Component) => (component.referenceYear === null ? "" : ` in ${component.referenceYear}`);
  if (growth && inflation) {
    return capital(growth.referenceYear === inflation.referenceYear ? `${economy}${inYear(growth)}, and ${prices}` : `${economy}${inYear(growth)}, and ${prices}${inYear(inflation)}`);
  }
  if (growth) return capital(`${economy}${inYear(growth)}`);
  if (inflation) return capital(`${prices}${inYear(inflation)}`);
  return null;
}

/**
 * "as held at the end of 2023", for a figure whose release names only the
 * quarter it was taken in. That is not the year the figure describes, so it is
 * never printed as one. Null for a release that dates its observations.
 */
export function editionInWords(upstreamRelease: string): string | null {
  const [, year, quarter] = /represented by (\d{4})-Q([1-4])$/.exec(upstreamRelease) ?? [];
  if (!year) return null;
  return quarter === "4" ? `as held at the end of ${year}` : `as held in quarter ${quarter} of ${year}`;
}

/** Why there is no figure, in place of the note the import left. */
export const absenceInWords = (reason: string | null): string | null =>
  reason === null ? null : /no non-null observation|no_observation_for/.test(reason) ? "The publisher has no figure for this place in these years" : reason.replace(/\.$/, "");

/** "12 of the 20 latest bills have been enacted". */
export function billsFinding(stages: readonly (number | null)[], enacted: number): string {
  const done = stages.filter((stage) => stage === enacted).length;
  const all = stages.length;
  if (all === 1) return done ? "The latest bill has been enacted" : "The latest bill is still on its way";
  return done === 0 ? `None of the ${all} latest bills has been enacted` : done === all ? `All ${all} latest bills have been enacted` : `${done} of the ${all} latest bills ${done === 1 ? "has" : "have"} been enacted`;
}

/**
 * "Civica has 13 memberships on record for Germany, three of them as a
 * founder". The lists are partial, so it counts records and never says how
 * many organizations a country belongs to, or which was its first.
 */
export function membershipFinding(countryName: string, current: number, founding: number): string {
  const place = inSentence(countryName);
  if (current === 0) return `No current membership of ${place} is on record`;
  const held = `Civica has ${current} ${current === 1 ? "membership" : "memberships"} on record for ${place}`;
  if (founding === 0) return held;
  return `${held}, ${current === 1 ? "" : founding === current ? "all " : `${inWords(founding)} of them `}as a founder`;
}

/** Who has been in office longest, or that they started together. Dates are recorded days, "2025-05-06". */
export function tenureFinding(people: readonly { name: string; start: string }[]): string | null {
  const [first, ...rest] = [...people].sort((a, b) => a.start.localeCompare(b.start));
  if (!first) return null;
  const day = formatPublicDate(first.start, "long");
  const month = formatPublicDate(first.start, { year: "numeric", month: "long" });
  if (rest.length === 0) return `${first.name} has been in office since ${month}`;
  const together = [first, ...rest.filter(({ start }) => start === first.start)];
  if (together.length === people.length) return `${people.length === 2 ? "Both" : `All ${inWords(people.length)}`} took office on ${day}`;
  // Two starts in one month need the day to be told apart.
  const since = rest.some(({ start }) => start !== first.start && start.slice(0, 7) === first.start.slice(0, 7)) ? day : month;
  return `${joinWords(together.map(({ name }) => name))} ${together.length === 1 ? "has" : "have"} been in office ${people.length === 2 ? "longer" : "longest"}, since ${since}`;
}
