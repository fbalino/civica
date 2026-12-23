import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import countryHeroArtIso3 from "./country-hero-art.generated.json";
import { countryHeroArtUrls, countryHeroPhoto } from "./country-hero-photos";

describe("country-hero-photos registry", () => {
  it("matches every complete light/dark WebP pair in public/hero-art/countries", () => {
    const dir = path.join(process.cwd(), "public", "hero-art", "countries");
    const files = readdirSync(dir);
    const seen = new Map<string, Set<"light" | "dark">>();

    for (const file of files) {
      const m = file.match(/^([a-z]{3})(-dark)?\.webp$/);
      if (!m) continue;
      const code = m[1];
      const set = seen.get(code) ?? new Set<"light" | "dark">();
      set.add(m[2] ? "dark" : "light");
      seen.set(code, set);
    }

    const diskPairs = [...seen.entries()]
      .filter(([, themes]) => themes.has("light") && themes.has("dark"))
      .map(([code]) => code)
      .sort();

    expect(countryHeroArtIso3).toEqual(diskPairs);
  });

  it("resolves URLs and captions for every registered ISO3 code", () => {
    for (const code of countryHeroArtIso3) {
      const urls = countryHeroArtUrls(code);
      expect(urls).toEqual({
        lightSrc: `/hero-art/countries/${code}.webp`,
        darkSrc: `/hero-art/countries/${code}-dark.webp`,
      });

      const photo = countryHeroPhoto(code.toUpperCase());
      expect(photo).not.toBeNull();
      expect(photo?.lightSrc).toBe(`/hero-art/countries/${code}.webp`);
      expect(photo?.darkSrc).toBe(`/hero-art/countries/${code}-dark.webp`);
      expect(photo?.lightCaption.trim().length).toBeGreaterThan(0);
      expect(photo?.darkCaption.trim().length).toBeGreaterThan(0);
      expect(photo?.kind).toBe("watercolor");
    }
  });

  it("returns null for unknown or empty ISO3 codes", () => {
    expect(countryHeroArtUrls("zzz")).toBeNull();
    expect(countryHeroPhoto("zzz")).toBeNull();
    expect(countryHeroArtUrls(null)).toBeNull();
    expect(countryHeroPhoto(undefined)).toBeNull();
  });
});
