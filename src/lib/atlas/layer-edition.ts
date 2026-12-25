import type { AtlasLayerSource } from "./types";

/**
 * The edition of a map layer in words. The stored labels are written for the
 * release record: "V-Dem v14 (via QoG CS Jan26)", "WB Country Classifications
 * FY2026". One this does not know is printed as it is stored.
 */
export function atlasLayerEdition({ upstreamVintageLabel }: Pick<AtlasLayerSource, "upstreamVintageLabel">): string {
  if (!upstreamVintageLabel) return "Edition not on record";
  const vdem = /^V-Dem v(\d+)(?: \(via QoG CS Jan(\d{2})\))?$/.exec(upstreamVintageLabel);
  if (vdem) return `Version ${vdem[1]}${vdem[2] ? `, from the Quality of Government dataset of January 20${vdem[2]}` : ""}`;
  const bank = /^WB Country Classifications FY(\d{4})$/.exec(upstreamVintageLabel);
  return bank ? `Classification for fiscal year ${bank[1]}` : upstreamVintageLabel;
}

/**
 * The year each edition of the Quality of Government cross-section is built
 * around, from its download page. It takes that year for every country that has
 * it and the nearest one, up to three years away, for the rest, without saying
 * which. The stored date of a class is only the day V-Dem released its data.
 */
const QOG_YEAR: Readonly<Record<string, number>> = { "26": 2022 };

/** The year the V-Dem classes describe, or null where the edition does not tell. */
export function regimeYear({ upstreamVintageLabel }: Pick<AtlasLayerSource, "upstreamVintageLabel">): number | null {
  return QOG_YEAR[/\(via QoG CS Jan(\d{2})\)$/.exec(upstreamVintageLabel ?? "")?.[1] ?? ""] ?? null;
}

/** "2022 or the nearest year with data", to stand after "for". */
export const regimeYearWords = (source: Pick<AtlasLayerSource, "upstreamVintageLabel">): string => {
  const year = regimeYear(source);
  return year === null ? "a year its source file does not give" : `${year} or the nearest year with data`;
};
