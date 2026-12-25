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
