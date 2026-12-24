import {
  COUNTRY_HERO_ART_ISO3,
  TERRITORY_HERO_ART_SLUGS,
  countryHeroArtUrls,
  territoryHeroArtUrls,
} from "./country-hero-art";
import { ENGRAVING_CAPTIONS } from "./engraving-captions";
import {
  DARK_TERRITORY_ENGRAVING_CAPTIONS,
  TERRITORY_ENGRAVING_CAPTIONS,
} from "./territory-engraving-captions";

export { countryHeroArtUrls, territoryHeroArtUrls };

export type CountryHeroPhoto = {
  lightSrc: string;
  darkSrc: string;
  lightCaption: string;
  darkCaption: string;
  kind?: "photographic" | "watercolor";
};

type CustomCountryHeroCaption = {
  lightCaption: string;
  darkCaption: string;
  kind?: "photographic" | "watercolor";
};

const CUSTOM_COUNTRY_HERO_CAPTIONS: Record<string, CustomCountryHeroCaption> = {
  bra: {
    lightCaption:
      "Brasília's National Congress twin towers and domes mirrored in morning basin water.",
    darkCaption:
      "Illuminated National Congress domes and twin towers reflecting across dusk water in Brasília.",
    kind: "watercolor",
  },
  fra: {
    lightCaption:
      "Paris Left Bank stone arches over the Seine with the Panthéon dome beyond.",
    darkCaption:
      "Gaslit Seine stone arches and mansard rooftops beneath the Panthéon silhouette.",
    kind: "watercolor",
  },
  gha: {
    lightCaption:
      "Accra's Independence Arch and coastal palm promenade beside the Atlantic surf.",
    darkCaption:
      "Independence Arch illuminated along Accra's quiet Atlantic palm shoreline.",
    kind: "watercolor",
  },
  jpn: {
    lightCaption:
      "Timber five-story pagoda, garden stone bridge, cedar ridges, and misty Mount Fuji.",
    darkCaption:
      "Stone lanterns and cedar reflections before a timber pagoda and Mount Fuji at night.",
    kind: "watercolor",
  },
  ury: {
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
  const code = iso3.toLowerCase();
  if (!COUNTRY_HERO_ART_ISO3.has(code)) return null;
  const urls = countryHeroArtUrls(code);
  if (!urls) return null;

  const custom = CUSTOM_COUNTRY_HERO_CAPTIONS[code];
  const baseCaption = ENGRAVING_CAPTIONS[code] ?? "";

  return {
    lightSrc: urls.lightSrc,
    darkSrc: urls.darkSrc,
    lightCaption: custom?.lightCaption ?? baseCaption,
    darkCaption:
      custom?.darkCaption ?? (baseCaption ? `${baseCaption} at night` : ""),
    kind: custom?.kind ?? "watercolor",
  };
}

export function territoryHeroPhoto(
  slug: string | null | undefined,
): CountryHeroPhoto | null {
  if (!slug) return null;
  const key = slug.toLowerCase();
  if (!TERRITORY_HERO_ART_SLUGS.has(key)) return null;
  const urls = territoryHeroArtUrls(key);
  if (!urls) return null;

  const baseCaption = TERRITORY_ENGRAVING_CAPTIONS[key] ?? "";
  const darkCaption =
    DARK_TERRITORY_ENGRAVING_CAPTIONS[key] ??
    (baseCaption ? `${baseCaption} at night` : "");

  return {
    lightSrc: urls.lightSrc,
    darkSrc: urls.darkSrc,
    lightCaption: baseCaption,
    darkCaption,
    kind: "watercolor",
  };
}
