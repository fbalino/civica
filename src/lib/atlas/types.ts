import type { JurisdictionStatusLabel } from "@/lib/jurisdictions/status-presentation";

/** One map-eligible sovereign state, as the world map and its table show it. */
export interface AtlasCountry {
  /** Lower-case ISO 3166-1 alpha-3 code: the map geometry's country key. */
  id: string;
  slug: string;
  iso2: string | null;
  name: string;
  region: string;
  gov: string;
  govDetail: string | null;
  capital: string;
  /** Compact population, e.g. "3M". */
  pop: string;
  status: JurisdictionStatusLabel;
}

/**
 * One country's values in the map layers, keyed in `AtlasLayerData` by the
 * `AtlasCountry` id. Upstream strings are kept as published ("Liberal
 * Democracy", "High income").
 */
export interface AtlasLayerValues {
  regimeType: string | null;
  incomeGroup: string | null;
}

/**
 * Provenance shared by every observation in one Atlas map layer. The client
 * receives this alongside the values so a legend and its tabular equivalent
 * can name the publisher and the exact retained source vintage rather than
 * implying that a Civica-derived score is being mapped.
 */
export interface AtlasLayerSource {
  sourceId: string;
  sourceName: string;
  sourceUrl: string | null;
  lastSyncedAt: string | null;
  upstreamVintageLabel: string | null;
  asOf: string | null;
  observedCountries: number;
}

export interface AtlasLayerData {
  values: Record<string, AtlasLayerValues>;
  sources: Record<"regime" | "income", AtlasLayerSource>;
}
