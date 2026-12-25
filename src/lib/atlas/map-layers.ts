/**
 * The variables the world map can be coloured by, in the order it offers them.
 *
 * Only a publisher's own classes. Civica Index and Pulse do not appear here,
 * and neither does a government classification of Civica's own. The classes,
 * their names, and their colours come from the chart kit
 * (`src/components/charts/world/layers.ts`), which the map, its key, its
 * readings, and its table all read.
 */
export const ATLAS_LAYER_KEYS = ["regime", "income"] as const;

export type AtlasLayerKey = (typeof ATLAS_LAYER_KEYS)[number];

/** What a country without a value means, for each layer. */
export const ATLAS_LAYER_MISSINGNESS: Record<AtlasLayerKey, string> = {
  regime:
    "Hatched countries have no V-Dem class on record. That is a gap, not a class.",
  income:
    "The World Bank leaves a few countries without an income group; they are hatched too.",
};
