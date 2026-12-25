/**
 * The upstream release a live fact row can truthfully name.
 *
 * Eleven sync adapters write a quarter that Civica typed once in May 2026
 * ("World Bank WDI 2026Q3") and every later run restamps. No publisher issued
 * those labels, so live surfaces drop them and rely on the row's own reference
 * date and retrieval date. Real edition names ("UN WPP 2024 Revision",
 * "UNDP HDR 2025", "IMF WEO 2026 April") pass through. Published vintages keep
 * the label they were cut with.
 */
export function statedPublisherVintage(stored: string | null): string | null {
  return stored && /\b20\d{2}Q[1-4]$/.test(stored) ? null : stored;
}
