/**
 * Canonical ISO-3166-1 alpha-3 normalization for external publishers.
 *
 * Civica's `jurisdictions` table stores Kosovo under `XKS`, whereas
 * international feeds (World Bank WDI, IMF WEO, OWID, V-Dem, Freedom House)
 * routinely emit the unofficial code `XKX`. Mapping external codes at ingestion
 * time preserves join parity without mutating stored jurisdiction rows.
 */
export const EXTERNAL_ISO3_ALIASES: Readonly<Record<string, string>> = {
  XKX: "XKS",
};

/** Normalize an external publisher's ISO3 code to Civica's canonical code. */
export function normalizeExternalIso3(
  iso3: string | null | undefined,
): string | null {
  if (!iso3) return null;
  const upper = iso3.trim().toUpperCase();
  if (!upper) return null;
  return EXTERNAL_ISO3_ALIASES[upper] ?? upper;
}

/**
 * Build an O(1) lookup map from normalized ISO3 codes (plus known external
 * aliases) to jurisdiction rows. Canonical codes always win over aliases if
 * both happen to exist.
 */
export function buildJurisdictionIso3Lookup<T extends { iso3: string | null }>(
  rows: readonly T[],
): Map<string, T> {
  const byIso3 = new Map<string, T>();
  for (const row of rows) {
    const code = row.iso3?.trim().toUpperCase();
    if (code) byIso3.set(code, row);
  }
  for (const [alias, canonical] of Object.entries(EXTERNAL_ISO3_ALIASES)) {
    const target = byIso3.get(canonical);
    if (target && !byIso3.has(alias)) {
      byIso3.set(alias, target);
    }
  }
  return byIso3;
}
