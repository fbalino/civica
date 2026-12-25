/**
 * How each stored Conditions unit reads on a page. Stored units are codes
 * (`index_1_5_inverted`); readers get the figure and what it is measured on.
 */
const UNIT_LABELS: Readonly<
  Record<string, { suffix: string; qualifier: string | null; digits?: number }>
> = {
  percent: { suffix: "%", qualifier: null },
  percent_annual_change: { suffix: "%", qualifier: "a year" },
  percent_labor_force: { suffix: "%", qualifier: "of the labor force" },
  // Both indices are published to three decimals.
  index_0_1: { suffix: "", qualifier: "on a 0 to 1 scale", digits: 3 },
  index_1_5_inverted: {
    suffix: "",
    qualifier: "on a 1 to 5 scale, lower is more peaceful",
    digits: 3,
  },
};

export interface ConditionsFigure {
  /** The publisher's number with its symbol, e.g. "-0.5%". */
  figure: string;
  /** What the number is measured on, e.g. "of the labor force". */
  qualifier: string | null;
}

export function conditionsFigure(
  value: number,
  nativeUnit: string,
): ConditionsFigure {
  const label = UNIT_LABELS[nativeUnit];
  const number = new Intl.NumberFormat("en", {
    maximumFractionDigits: label?.digits ?? 2,
  }).format(value);
  return label
    ? { figure: `${number}${label.suffix}`, qualifier: label.qualifier }
    : { figure: number, qualifier: nativeUnit.replaceAll("_", " ") };
}
