/**
 * The sentences a country's data page is headed by. Each is worked out from
 * the figures under it, says no more than they do, and passes no judgment:
 * "higher", "lower", "covers", never "better".
 */
import { formatChartValue, joinWords } from "@/lib/charts";
import { conditionsFigure } from "@/lib/conditions/unit-labels";

const NUMBERS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const inWords = (count: number) => NUMBERS[count] ?? String(count);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface Interval {
  publisher: string;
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
  return `${first.publisher} puts the ${first.measure} at ${print(first.value)}, somewhere from ${print(first.low)} to ${print(first.high)}`;
}

/** Where a country's figure stands against the middle one, counted over the measures that have it. */
export function medianFinding(name: string, measures: readonly { own: number | null; values: readonly number[] }[]): string | null {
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
  const all = read.length;
  if (all === 1) return `${name}’s figure is ${above ? "higher than" : below ? "lower than" : "the same as"} the median state’s on the one measure that covers it`;
  if (above === all || below === all) return `${name}’s figures are ${above ? "higher" : "lower"} than the median state’s on ${all === 2 ? "both" : `all ${inWords(all)}`} measures`;
  const parts = [above > 0 ? `higher on ${inWords(above)}` : null, below > 0 ? `lower on ${inWords(below)}` : null, all - above - below > 0 ? `the same on ${inWords(all - above - below)}` : null].filter((part) => part !== null);
  return `Against the median state, ${name}’s figure is ${joinWords(parts)}`;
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

/** "12 of the 20 latest bills have been enacted". */
export function billsFinding(stages: readonly (number | null)[], enacted: number): string {
  const done = stages.filter((stage) => stage === enacted).length;
  const all = stages.length;
  if (all === 1) return done ? "The latest bill has been enacted" : "The latest bill is still on its way";
  return done === 0 ? `None of the ${all} latest bills has been enacted` : done === all ? `All ${all} latest bills have been enacted` : `${done} of the ${all} latest bills ${done === 1 ? "has" : "have"} been enacted`;
}
