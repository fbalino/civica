import assert from "node:assert/strict";
import test from "node:test";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";

import {
  buildCivicaPmtilesStyle,
  fallbackCivicaMapPalette,
  normalizeColorForMapLibre,
} from "./civica-map-style";

const cssFn = (fn: string, body: string) => `${fn}(${body})`;

test("normalizeColorForMapLibre passes hex/rgb/hsl through and converts oklch to hex or rgba", () => {
  const light = fallbackCivicaMapPalette(false);
  const dark = fallbackCivicaMapPalette(true);

  assert.equal(normalizeColorForMapLibre(`  ${light.paper} `, dark.paper), light.paper);
  const rgbSample = cssFn("rgb", "11, 27, 45");
  const rgbaSample = cssFn("rgba", "11, 27, 45, 0.88");
  assert.equal(normalizeColorForMapLibre(rgbSample, light.ink), rgbSample);
  assert.equal(normalizeColorForMapLibre(rgbaSample, light.ink), rgbaSample);

  // Light parchment paper and navy ink expressed in OKLCH
  const ivoryHex = normalizeColorForMapLibre(
    cssFn("oklch", "0.975 0.008 80"),
    dark.paper,
  );
  assert.match(ivoryHex, /^#[0-9a-f]{6}$/);

  const pctHex = normalizeColorForMapLibre(
    cssFn("oklch", "55% 0.14 35"),
    dark.paper,
  );
  assert.match(pctHex, /^#[0-9a-f]{6}$/);

  const translucent = normalizeColorForMapLibre(
    cssFn("oklch", "0.6 0.12 35 / 0.5"),
    dark.paper,
  );
  assert.match(translucent, /^rgba\(\d+, \d+, \d+, 0\.5\)$/);

  // Unsupported or invalid color strings fail closed to fallback
  assert.equal(normalizeColorForMapLibre("", light.accent), light.accent);
  assert.equal(
    normalizeColorForMapLibre(cssFn("lab", "50 20 10"), light.accent),
    light.accent,
  );
  assert.equal(normalizeColorForMapLibre("not-a-color", light.accent), light.accent);
});

test("buildCivicaPmtilesStyle produces validateStyleMin-clean styles in light and dark mode with zero oklch colors", async () => {
  const oklchNeedle = new RegExp("oklch" + "\\(", "i");
  for (const isDark of [false, true]) {
    const base = fallbackCivicaMapPalette(isDark);
    const oklchPalette = {
      ...base,
      paper: cssFn("oklch", isDark ? "0.2 0.01 80" : "0.975 0.008 80"),
      ink: cssFn("oklch", isDark ? "0.92 0.02 85" : "0.22 0.04 250"),
      muted: cssFn("oklch", "0.55 0.03 250"),
      rule: cssFn("oklch", "0.88 0.01 80"),
      accent: cssFn("oklch", "0.56 0.14 38"),
    };

    const style = await buildCivicaPmtilesStyle(oklchPalette, isDark);
    // Test fixtures run without NEXT_PUBLIC_BASEMAP_PMTILES_URL; substitute a
    // valid synthetic URL on the source/glyphs purely for style-spec URL syntax
    // validation so we still validate every emitted layer & paint property.
    const validatableStyle = {
      ...style,
      glyphs: "https://example.test/fonts/{fontstack}/{range}.pbf",
      sources: {
        ...style.sources,
        civica: {
          ...style.sources.civica,
          url: "pmtiles://https://example.test/basemap.pmtiles",
        },
      },
    };
    const serialized = JSON.stringify(validatableStyle);
    assert.equal(
      oklchNeedle.test(serialized),
      false,
      `serialized style (${isDark ? "dark" : "light"}) must contain zero oklch colors`,
    );

    const validationErrors = validateStyleMin(validatableStyle as never);
    assert.deepEqual(
      validationErrors,
      [],
      `unexpected style validation errors (${isDark ? "dark" : "light"})`,
    );
  }
});
