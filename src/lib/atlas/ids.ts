// Civica Atlas uses two identifier spaces:
//   - 3-letter atlas id ("fra", "usa"): static data layer, SVG path data-id,
//     compare pin state, and the /api/countries/<id>/international endpoint
//   - DB slug ("france", "united-states"): every other API route and the
//     canonical public URL (/country/<slug>)

// Minimal structural type: works with both `Country` (data.ts) and
// `AtlasCountry` (load-atlas-data.ts) without importing either.
interface HasIdAndSlug {
  id: string;
  slug?: string;
}

export function atlasIdToSlug<T extends HasIdAndSlug>(
  id: string,
  countries: readonly T[],
): string {
  const match = countries.find((c) => c.id === id);
  return match?.slug ?? id.toLowerCase();
}
