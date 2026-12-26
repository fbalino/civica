/** Reading the figures the Factbook prints as text, such as "$2.64 billion (2023 est.)". */

export interface Dated {
  text: string;
  /** As printed: "2023", "2020–25", "January 2026". */
  year: string | null;
  estimate: boolean;
}

const STAMP = /\s*\(((?:[A-Z][a-z]+ (?:\d{1,2}, )?)?(?:19|20)\d\d(?:–\d{2,4})?)(,? est\.?)?\)/g;

/**
 * Takes the year out of a value. A value with several stamps packs several
 * figures, so it is left whole: nothing says which year goes with which.
 */
export function dated(text: string): Dated {
  const stamps = [...text.matchAll(STAMP)];
  if (stamps.length !== 1) return { text, year: null, estimate: false };
  const [stamp, year, estimate] = stamps[0];
  return { text: text.replace(stamp, "").replace(/\s+([;,.])/g, "$1").trim(), year, estimate: Boolean(estimate) };
}

export const yearText = ({ year, estimate }: Dated) => (year ? `${year}${estimate ? " est." : ""}` : "");

export interface Amount {
  value: number;
  /** What follows the number. Two amounts compare only when these match. */
  unit: string;
}

const SCALE: Record<string, number> = { trillion: 1e12, billion: 1e9, million: 1e6 };
const NUMBER = /^([-−]?)(\$?)([-−]?)(\d[\d,]*(?:\.\d+)?|\.\d+)(?:\s+(trillion|billion|million)\b)?/;

/** Null unless the whole value is one figure: a range, a list or a remark is printed and never drawn. */
export function amount(text: string): Amount | null {
  const match = text.match(NUMBER);
  if (!match) return null;
  const rest = text.slice(match[0].length);
  if (/\d/.test(rest.replace(/\/1,?0+\b/, "").replace(/\bCO2\b|\b1\.\d+-m\b/, "")) || /^[-–/:]\s*\d/.test(rest)) return null;
  const sign = match[1] || match[3] ? -1 : 1;
  return {
    value: sign * Number(match[4].replaceAll(",", "")) * (SCALE[match[5]] ?? 1),
    unit: `${match[2]}${rest.replace(/^\s+/, "")}`,
  };
}

const REPEATED_UNIT = / (?:of (?:GDP|total population|population|national budget|household expenditures|total installed capacity)|liters of pure alcohol|metric tonnes of CO2|cubic meters)$/;

/** A figure at the size of a label. The unit it drops must be printed once beside the drawing. */
export const shortAmount = (text: string) =>
  text
    .replace(REPEATED_UNIT, "")
    .replace(/ trillion\b/, "tn")
    .replace(/ billion\b/, "bn")
    .replace(/ million\b/, "m")
    .replace(/^-(?=[\d$])/, "−")
    .replace(/^\$-/, "−$");

const minus = (text: string) => text.replace(/^-(?=[\d$])/, "−").replace(/^\$-/, "−$");

/** A number with what it counts, and "sq km" itself, never fall on two lines. For display only: amounts are read from the plain text. */
export const together = (text: string) =>
  text
    .replace(/\bsq (km|m|mi)\b/g, "sq\u00a0$1")
    .replace(/(\d) (?=(?:sq\u00a0)?(?:km|m|cm|mm|nm|ha|kW|kWh|bbl|cu|mt|metric|million|billion|trillion|percent)\b)/g, "$1\u00a0");

/** A value as the page sets it. The Factbook's "NA" alone in a field says that it has none. */
export const asSet = (text: string) => (text === "NA" ? "Not available" : together(minus(text)));

const LEADING = /^([-−]?\$?[\d.,]+(?: (?:billion|million|trillion))?%?(?: (?:km|m|kW|years)\b)?)\s+(.+)$/;

/** Splits "8.5 micrograms per cubic meter", so that the figure can be set large and its unit small. */
export function splitFigure(text: string): [figure: string, unit: string] {
  const date = text.match(/^([A-Z][a-z]+ \d{1,2}, \d{4})\s*\((.+)\)$/);
  if (date) return [date[1], date[2]];
  if (text.length < 10) return [text, ""];
  const match = text.match(LEADING);
  return match && !/^[A-Z][a-z]+ \d{4}/.test(match[2]) ? [match[1], match[2]] : [text, ""];
}
