export interface CountryValue {
  /** Country slug or code. The same key in several strips is one country. */
  key: string;
  name: string;
  value: number;
  /** Optional grouping such as continent, when the chart lets readers color by region. */
  group?: string | null;
}

export interface DistributionSummary {
  /** Lowest to highest. */
  sorted: CountryValue[];
  median: number;
  /** Everyone at the lowest and at the highest value. */
  lowest: CountryValue[];
  highest: CountryValue[];
}

/** Orders the values and finds what a reader needs named. Null when there are none. */
export function summarize(values: readonly CountryValue[]): DistributionSummary | null {
  if (values.length === 0) return null;
  if (values.some(({ value }) => !Number.isFinite(value))) {
    throw new RangeError("A country without a value is not part of a distribution; count it as missing");
  }
  const sorted = [...values].sort((a, b) => a.value - b.value || (a.name < b.name ? -1 : 1));
  const middle = sorted.length / 2;
  const median = (sorted[Math.ceil(middle) - 1].value + sorted[Math.floor(middle)].value) / 2;
  const at = (value: number) => sorted.filter((item) => item.value === value);
  return { sorted, median, lowest: at(sorted[0].value), highest: at(sorted[sorted.length - 1].value) };
}

/** "Monaco 89.8", or "Monaco and 3 more 100%" when an extreme is shared. */
export function extremeText(at: readonly CountryValue[], format: (value: number) => string): string {
  const others = at.length - 1;
  return `${at[0].name}${others > 0 ? ` and ${others} more` : ""} ${format(at[0].value)}`;
}
