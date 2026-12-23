import countryHeroArtIso3 from "./country-hero-art.generated.json";

export const COUNTRY_HERO_ART_ISO3: ReadonlySet<string> = new Set(
  countryHeroArtIso3.map((code) => code.toLowerCase()),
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
