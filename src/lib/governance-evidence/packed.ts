import type { EvidenceValue } from "./measures";

/** A country's figure as the page sends it: key, name, value, and the interval where there is one. */
export type PackedValue = readonly [key: string, name: string, value: number, low?: number, high?: number];

export const packValues = (values: readonly EvidenceValue[]): PackedValue[] =>
  values.map(({ key, name, value, interval }) => (interval ? [key, name, value, interval.low, interval.high] : [key, name, value]));

export const unpackValue = ([key, name, value, low, high]: PackedValue): EvidenceValue => ({ key, name, value, ...(low === undefined || high === undefined ? null : { interval: { low, high } }) });
