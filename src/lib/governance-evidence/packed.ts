import type { EvidenceValue } from "./measures";

/** A country's figure as the page sends it: key, name, value, and the interval where there is one. */
export type PackedValue = readonly [key: string, name: string, value: number, low?: number, high?: number];

export const packValues = (values: readonly EvidenceValue[]): PackedValue[] =>
  values.map(({ key, name, value, interval }) => (interval ? [key, name, value, interval.low, interval.high] : [key, name, value]));

/** Sorts after every country's name, so a shared end is told by the name that was kept. */
const UNNAMED = "not named";

/**
 * The same for a publisher whose terms do not allow a list of all its figures.
 * The browser gets the shape of the line in order of size, and the names of
 * the two ends that the figure prints. Nobody else can be told from it.
 */
export function packUnnamed(values: readonly EvidenceValue[]): PackedValue[] {
  const sorted = [...values].sort((a, b) => a.value - b.value || (a.name < b.name ? -1 : 1));
  const ends = [sorted[0]?.value, sorted[sorted.length - 1]?.value];
  const named = new Set(ends.flatMap((end) => sorted.find(({ value }) => value === end) ?? []));
  return packValues(sorted.map((item, index) => (named.has(item) ? item : { ...item, key: String(index), name: UNNAMED })));
}

export const unpackValue = ([key, name, value, low, high]: PackedValue): EvidenceValue => ({ key, name, value, ...(low === undefined || high === undefined ? null : { interval: { low, high } }) });
