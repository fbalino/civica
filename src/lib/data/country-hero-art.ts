import countryHeroArtIso3 from "./country-hero-art.generated.json";
import territoryHeroArtSlugs from "./territory-hero-art.generated.json";

export const COUNTRY_HERO_ART_ISO3: ReadonlySet<string> = new Set(
  countryHeroArtIso3.map((code) => code.toLowerCase()),
);

export const TERRITORY_HERO_ART_SLUGS: ReadonlySet<string> = new Set(
  territoryHeroArtSlugs.map((slug) => slug.toLowerCase()),
);

export type CountryHeroArtUrls = {
  lightSrc: string;
  darkSrc: string;
};

/**
 * Lightweight, client-safe lookup returning Tonalist hero painting URLs when
 * a complete light/dark WebP pair exists in /public/hero-art/countries/.
 */
export function countryHeroArtUrls(
  iso3: string | null | undefined,
): CountryHeroArtUrls | null {
  if (!iso3) return null;
  const code = iso3.toLowerCase();
  if (!COUNTRY_HERO_ART_ISO3.has(code)) return null;
  return {
    lightSrc: `/hero-art/countries/${code}.webp`,
    darkSrc: `/hero-art/countries/${code}-dark.webp`,
  };
}

/**
 * Lightweight, client-safe lookup returning Tonalist hero painting URLs when
 * a complete light/dark WebP pair exists in /public/hero-art/territories/.
 */
export function territoryHeroArtUrls(
  slug: string | null | undefined,
): CountryHeroArtUrls | null {
  if (!slug) return null;
  const key = slug.toLowerCase();
  if (!TERRITORY_HERO_ART_SLUGS.has(key)) return null;
  return {
    lightSrc: `/hero-art/territories/${key}.webp`,
    darkSrc: `/hero-art/territories/${key}-dark.webp`,
  };
}
