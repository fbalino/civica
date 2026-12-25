/**
 * Colours that stand for categories must look different from each other in
 * both themes, and each must stand off the page without an outline.
 */
import { needsEdge } from "@/lib/charts/palette";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { contrastRatio, oklabDistance, parseOklch, type Oklch } from "./oklab";
import { readTokenModel, TOKEN_STYLESHEET, type Theme } from "./token-model";

const tokens = readTokenModel(readFileSync(TOKEN_STYLESHEET, "utf8"));
const MIN_DISTANCE = 0.06;

const FAMILIES: Record<string, RegExp> = {
  "regime class": /^--class-/,
  "constitutional form": /^--form-/,
  "branch of government": /^--branch-/,
  publisher: /^--publisher-/,
  series: /^--series-/,
};

function color(name: string, theme: Theme): Oklch {
  const parsed = parseOklch(tokens.resolve(name, theme));
  assert.ok(parsed, `${name} must resolve to an oklch() colour in ${theme}`);
  return parsed;
}

for (const [family, pattern] of Object.entries(FAMILIES)) {
  const members = [...tokens.light.keys()].filter((name) => pattern.test(name));
  for (const theme of ["light", "dark"] as const) {
    test(`${family} colours are distinguishable in ${theme}`, () => {
      assert.ok(members.length >= 3, `expected a family, found ${members.length}`);
      const tooClose = members.flatMap((a, index) =>
        members.slice(index + 1).flatMap((b) => {
          const distance = oklabDistance(color(a, theme), color(b, theme));
          return distance < MIN_DISTANCE ? [`${a} / ${b}: ${distance.toFixed(3)}`] : [];
        }),
      );
      assert.deepEqual(tooClose, []);
    });
  }

  test(`${family} colours reach 3:1 on the page and on a raised surface, or have an edge that does`, () => {
    // palette.test.ts measures the edges.
    const faint = members.filter((name) => !needsEdge(`var(${name})`)).flatMap((name) =>
      (["light", "dark"] as const).flatMap((theme) =>
        ["--surface-page", "--surface-raised"].flatMap((surface) => {
          const ratio = contrastRatio(color(name, theme), color(surface, theme));
          return ratio < 3 ? [`${name} on ${surface}, ${theme}: ${ratio.toFixed(2)}`] : [];
        }),
      ),
    );
    assert.deepEqual(faint, []);
  });
}
