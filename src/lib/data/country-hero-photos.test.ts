import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import countryHeroArtIso3 from "./country-hero-art.generated.json";
import territoryHeroArtSlugs from "./territory-hero-art.generated.json";
import {
  countryHeroArtUrls,
  countryHeroPhoto,
  territoryHeroArtUrls,
  territoryHeroPhoto,
} from "./country-hero-photos";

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

    assert.deepEqual(countryHeroArtIso3, diskPairs);
  });

  it("resolves URLs and captions for every registered ISO3 code", () => {
    for (const code of countryHeroArtIso3) {
      const urls = countryHeroArtUrls(code);
      assert.deepEqual(urls, {
        lightSrc: `/hero-art/countries/${code}.webp`,
        darkSrc: `/hero-art/countries/${code}-dark.webp`,
      });

      const photo = countryHeroPhoto(code.toUpperCase());
      assert.ok(photo);
      assert.equal(photo.lightSrc, `/hero-art/countries/${code}.webp`);
      assert.equal(photo.darkSrc, `/hero-art/countries/${code}-dark.webp`);
      assert.ok(photo.lightCaption.trim().length > 0);
      assert.ok(photo.darkCaption.trim().length > 0);
      assert.equal(photo.kind, "watercolor");
    }
  });

  it("returns null for unknown or empty ISO3 codes", () => {
    assert.equal(countryHeroArtUrls("zzz"), null);
    assert.equal(countryHeroPhoto("zzz"), null);
    assert.equal(countryHeroArtUrls(null), null);
    assert.equal(countryHeroPhoto(undefined), null);
  });

  it("matches every complete light/dark WebP pair in public/hero-art/territories", () => {
    const dir = path.join(process.cwd(), "public", "hero-art", "territories");
    let files: string[] = [];
    try {
      files = readdirSync(dir);
    } catch {
      files = [];
    }
    const seen = new Map<string, Set<"light" | "dark">>();

    for (const file of files) {
      const m = file.match(/^([a-z0-9-]+?)(-dark)?\.webp$/);
      if (!m) continue;
      const slug = m[1];
      const set = seen.get(slug) ?? new Set<"light" | "dark">();
      set.add(m[2] ? "dark" : "light");
      seen.set(slug, set);
    }

    const diskPairs = [...seen.entries()]
      .filter(([, themes]) => themes.has("light") && themes.has("dark"))
      .map(([slug]) => slug)
      .sort();

    assert.deepEqual(territoryHeroArtSlugs, diskPairs);
  });

  it("resolves URLs and captions for every registered territory slug", () => {
    for (const slug of territoryHeroArtSlugs) {
      assert.deepEqual(territoryHeroArtUrls(slug), {
        lightSrc: `/hero-art/territories/${slug}.webp`,
        darkSrc: `/hero-art/territories/${slug}-dark.webp`,
      });
      const photo = territoryHeroPhoto(slug);
      assert.ok(photo);
      assert.ok(photo.lightCaption.trim().length > 0);
      assert.ok(photo.darkCaption.trim().length > 0);
      assert.equal(photo.kind, "watercolor");
    }
    assert.equal(territoryHeroArtUrls("unknown-territory"), null);
    assert.equal(territoryHeroPhoto(null), null);
  });
});
