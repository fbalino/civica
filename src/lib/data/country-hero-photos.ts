export type CountryHeroPhoto = {
  lightSrc: string;
  darkSrc: string;
  lightCaption: string;
  darkCaption: string;
  kind?: "photographic" | "watercolor";
};

const COUNTRY_HERO_PHOTOS: Record<string, CountryHeroPhoto> = {
  bra: {
    lightSrc: "/hero-art/countries/bra.webp",
    darkSrc: "/hero-art/countries/bra-dark.webp",
    lightCaption:
      "Brasília's National Congress twin towers and domes mirrored in morning basin water.",
    darkCaption:
      "Illuminated National Congress domes and twin towers reflecting across dusk water in Brasília.",
    kind: "watercolor",
  },
  fra: {
    lightSrc: "/hero-art/countries/fra.webp",
    darkSrc: "/hero-art/countries/fra-dark.webp",
    lightCaption:
      "Paris Left Bank stone arches over the Seine with the Panthéon dome beyond.",
    darkCaption:
      "Gaslit Seine stone arches and mansard rooftops beneath the Panthéon silhouette.",
    kind: "watercolor",
  },
  gha: {
    lightSrc: "/hero-art/countries/gha.webp",
    darkSrc: "/hero-art/countries/gha-dark.webp",
    lightCaption:
      "Accra's Independence Arch and coastal palm promenade beside the Atlantic surf.",
    darkCaption:
      "Independence Arch illuminated along Accra's quiet Atlantic palm shoreline.",
    kind: "watercolor",
  },
  jpn: {
    lightSrc: "/hero-art/countries/jpn.webp",
    darkSrc: "/hero-art/countries/jpn-dark.webp",
    lightCaption:
      "Timber five-story pagoda, garden stone bridge, cedar ridges, and misty Mount Fuji.",
    darkCaption:
      "Stone lanterns and cedar reflections before a timber pagoda and Mount Fuji at night.",
    kind: "watercolor",
  },
  ury: {
    lightSrc: "/hero-art/countries/ury.webp",
    darkSrc: "/hero-art/countries/ury-dark.webp",
    lightCaption:
      "Montevideo's Palacio Salvo skyline rising behind the curved Rambla seawall.",
    darkCaption:
      "Palacio Salvo overlooking the lantern-lit Montevideo Rambla and Río de la Plata.",
    kind: "watercolor",
  },
};

export function countryHeroPhoto(
  iso3: string | null | undefined,
): CountryHeroPhoto | null {
  if (!iso3) return null;
  return COUNTRY_HERO_PHOTOS[iso3.toLowerCase()] ?? null;
}
