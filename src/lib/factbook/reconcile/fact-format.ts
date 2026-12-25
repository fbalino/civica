import { getFactKey } from "./fact-keys";
import type { FactRow } from "./types";

/**
 * How a reconciled number reads: its rounding, its unit in words, and whether
 * a gap between two of them is a share or a plain difference. One place, so a
 * value looks the same in a table, in its source card, and in a comparison.
 */
export interface FactFormat {
  /** The number with its sign, currency, or percent. */
  value: (value: number) => string;
  /** Said after the value, when it is not part of it. */
  unit: string | null;
  /** Rounds to what the coarsest publisher prints, before two values are compared. */
  round: (value: number) => number;
  /** Amounts differ by a share of the value shown; rates and scores by a plain difference. */
  gap: "share" | "difference";
  /** Said after a plain difference. */
  gapUnit: string;
}

const MINUS = "−";
const SCALES = [
  { size: 1e12, word: "trillion", digits: 3 },
  { size: 1e9, word: "billion", digits: 1 },
  { size: 1e6, word: "million", digits: 1 },
] as const;

const grouped = (value: number, digits: number, least = digits) =>
  Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: least, maximumFractionDigits: digits });
const roundTo = (digits: number) => (value: number) => Number(value.toFixed(digits));
/** The sign goes in front of a currency, and a value that rounds to zero has none. */
const signed = (value: number, text: string) => (value < 0 && /[1-9]/.test(text) ? `${MINUS}${text}` : text);

/** 23,100,000,000 as "23.1 billion". Below a million, in full. */
function inWords(value: number): string {
  const scale = SCALES.find(({ size }) => Math.abs(value) >= size);
  return scale ? `${grouped(value / scale.size, scale.digits, 1)} ${scale.word}` : grouped(value, 0);
}

const plain = (digits: number, unit: string | null, gapUnit = ""): FactFormat => ({
  value: (value) => signed(value, grouped(value, digits)),
  unit,
  round: roundTo(digits),
  gap: "difference",
  gapUnit,
});
const percent = (digits: number): FactFormat => ({
  ...plain(digits, null, " points"),
  value: (value) => signed(value, `${grouped(value, digits)}%`),
});
const amount = (unit: string | null): FactFormat => ({ ...plain(0, unit), gap: "share" });
const dollars = (size: number): FactFormat => ({
  ...plain(0, null),
  value: (value) => signed(value, `$${inWords(value * size)}`),
  round: (value) => value,
  gap: "share",
});

const BY_UNIT: Record<string, FactFormat> = {
  "%": percent(1),
  "% of GDP": percent(1),
  people: amount(null),
  subscriptions: amount(null),
  km2: amount("km²"),
  km: amount("km"),
  USD: dollars(1),
  "USD billions": dollars(1e9),
  "international $ (2017 PPP)": dollars(1),
  kWh: { ...amount("kWh"), value: (value) => signed(value, inWords(value)) },
  Mt: { ...plain(1, "million tonnes"), gap: "share" },
  years: plain(1, "years", " years"),
  "per 1000": plain(1, "per 1,000 people"),
  "per 1000 live births": plain(1, "per 1,000 live births"),
  "per 100,000 live births": plain(0, "per 100,000 live births"),
  "births per woman": plain(1, "children per woman"),
  "index (0–1)": plain(3, null),
  rank: plain(0, null, " places"),
};

const BY_KEY: Record<string, FactFormat> = {
  // Growth of a tenth of a percent and none at all are different facts.
  population_growth_rate: percent(2),
  suffrage_age: plain(0, "years", " years"),
};

const UNREGISTERED: FactFormat = { ...plain(3, null), value: (value) => signed(value, grouped(value, 3, 0)) };

const fewest = (values: readonly number[]) => Math.max(0, ...values.map((value) => (String(Number(value.toPrecision(12))).split(".")[1] ?? "").length));

/** Round numbers under a scale, all to the same precision: 3.40 million, 3.45 million. */
export function axisLabels(factKey: string, values: readonly number[]): string[] {
  const { value: full } = factFormat(factKey);
  const unit = getFactKey(factKey)?.unit ?? "";
  const whole = unit === "USD billions" ? 1e9 : 1;
  const largest = Math.max(...values.map((value) => Math.abs(value * whole)));
  const scale = largest >= 1e6 ? SCALES.find(({ size }) => largest >= size) : undefined;
  const reduced = values.map((value) => (value * whole) / (scale?.size ?? 1));
  const digits = fewest(reduced);
  const [before, after] = [full(1).startsWith("$") ? "$" : "", full(1).endsWith("%") ? "%" : ""];
  return reduced.map((value) => signed(value, `${before}${grouped(value, digits)}${after}${scale ? ` ${scale.word}` : ""}`));
}

export function factFormat(factKey: string): FactFormat {
  return BY_KEY[factKey] ?? BY_UNIT[getFactKey(factKey)?.unit ?? ""] ?? UNREGISTERED;
}

const TITLES: Record<string, string> = {
  gdp_nominal_usd_billions: "GDP at current prices",
  gdp_ppp_usd_billions: "GDP, purchasing power parity",
  gdp_ppp: "GDP, purchasing power parity",
  gdp_per_capita_usd: "GDP per person, purchasing power parity",
  gdp_per_capita_ppp: "GDP per person, purchasing power parity",
  gdp_real_growth_rate: "Growth of real GDP",
  gdp_growth_rate: "Growth of real GDP",
  inflation_rate: "Inflation, consumer prices",
  inflation_rate_pct: "Inflation, consumer prices",
  public_debt_pct_gdp: "Public debt, share of GDP",
  military_expenditure_pct_gdp: "Military spending, share of GDP",
  urbanization_rate: "People living in cities",
  internet_users_pct: "People using the internet",
  fertility_rate: "Children per woman",
  gni_per_capita_ppp_usd: "National income per person",
  hdi_score: "Human Development Index",
  hdi_rank: "Human Development Index, rank",
  government_type: "Government type",
  government_form_description: "Form of government",
};

/** What a fact is called where the page has not already named it. */
export function factTitle(factKey: string): string {
  return TITLES[factKey] ?? getFactKey(factKey)?.label ?? "Fact";
}

const CURRENT_INTERNATIONAL = "in current international dollars";
const DOLLARS_OF_2021 = "in 2021 dollars";

/**
 * Whose dollars. Publishers price these facts differently, and the stored rows
 * do not say so; this is read off the series each adapter requests: World Bank
 * NY.GDP.PCAP.PP.CD, IMF PPPGDP and PPPPC, and the Factbook's "Real GDP
 * (purchasing power parity)", whose own note says "data in 2021 dollars".
 */
const PRICE_BASIS: Record<string, Record<string, string>> = {
  gdp_ppp_usd_billions: { cia_factbook: DOLLARS_OF_2021, imf_weo: CURRENT_INTERNATIONAL },
  gdp_ppp: { cia_factbook: DOLLARS_OF_2021 },
  gdp_per_capita_usd: {
    world_bank: CURRENT_INTERNATIONAL,
    imf_weo: CURRENT_INTERNATIONAL,
    cia_factbook: DOLLARS_OF_2021,
  },
  gdp_per_capita_ppp: { cia_factbook: DOLLARS_OF_2021 },
};

/**
 * The prices a publisher counts in, or null when every publisher of the fact
 * counts the same way. One nobody has checked is "not stated", which matches
 * no other, so no gap is ever drawn from it.
 */
export function priceBasis(factKey: string, sourceId: string): string | null {
  const bases = PRICE_BASIS[factKey];
  return bases ? (bases[sourceId] ?? "price basis not stated") : null;
}

/**
 * The number a record holds, or null when it holds words. The numeric column
 * keeps about seven digits, so a figure the publisher prints in full is read
 * from its text; without one, digits the column cannot vouch for are zeros. A
 * fact without a unit is a name, and its number only a code for it.
 */
export function factNumber(row: Pick<FactRow, "factKey" | "factValue" | "factValueNumeric">): number | null {
  const stored = row.factValueNumeric;
  if (stored === null) return null;
  const text = row.factValue?.trim() ?? "";
  const printed = /^-?\d[\d,]*(\.\d+)?/.exec(text)?.[0];
  if (!getFactKey(row.factKey)?.unit && text !== "" && printed !== text) return null;
  const exact = printed ? Number(printed.replaceAll(",", "")) : Number.NaN;
  return Math.abs(exact - stored) <= Math.abs(stored) * 1e-6 ? exact : Number(stored.toPrecision(7));
}
