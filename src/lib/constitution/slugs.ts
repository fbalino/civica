/**
 * Shared `?c=` slug parsing for multi-country reader surfaces.
 *
 * The Compare page and the Constitution Explorer read the `c` search param
 * identically: deduped, capped, order-preserving.
 */

/** Default cap on how many countries a comparison surface accepts. */
export const DEFAULT_MAX_SLUGS = 4;

/**
 * Normalize a raw `searchParams.c` value (string | string[] | undefined) into
 * an ordered, deduped list of non-empty slug strings, capped at `max`.
 *
 * The first slug is the "primary" country (the one being read); any remaining
 * slugs are cross-reference peers.
 */
export function parseCountrySlugs(
  raw: string | string[] | undefined,
  max: number = DEFAULT_MAX_SLUGS,
): string[] {
  const arr: string[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of arr) {
    if (typeof s !== "string") continue;
    const slug = s.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * The Constitution Explorer address for the country being read (first slug)
 * and the countries it is compared with. The country is the path, so every
 * reader of one constitution shares one cached page; peers and the topic are
 * read in the browser.
 */
export function constitutionReaderPath(
  slugs: readonly string[],
  options: { topic?: string; anchorId?: string; view?: "compare" } = {},
): string {
  const [primary, ...peers] = slugs;
  if (!primary) return "/constitution";
  const query = new URLSearchParams(peers.map((slug) => ["c", slug]));
  if (options.topic) query.set("topic", options.topic);
  // A topic or a second country opens the comparison by itself.
  else if (options.view && peers.length === 0) query.set("view", options.view);
  const search = query.size > 0 ? `?${query}` : "";
  const hash = options.anchorId
    ? `#${encodeURIComponent(options.anchorId)}`
    : "";
  return `/constitution/${encodeURIComponent(primary)}${search}${hash}`;
}
