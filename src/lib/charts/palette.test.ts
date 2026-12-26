import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  assignColors,
  CHART_CATEGORICAL,
  CHART_CONTEXT,
  CHART_DIVERGING,
  CHART_INTERVAL,
  CHART_NEUTRAL,
  CHART_PARTY,
  CHART_SELECTED,
  CHART_SEQUENTIAL,
  BRANCH_COLORS,
  CHART_TINTS,
  CONTINENT_COLORS,
  continentColor,
  divergingColor,
  divergingGradient,
  divergingReach,
  ELECTORAL_SYSTEM_COLORS,
  needsEdge,
  partySlotsBeside,
  PUBLISHER_COLORS,
  publisherColor,
  rampColor,
  REGIME_CLASSES,
  sequentialColor,
} from "./palette";
import { colorBlindDifference, contrast, difference, inGamut, oklab, readColor, readTokens, toHex, withLightness, type Theme } from "./palette-audit";
import validation from "./palette-validation.json";

// Colors come from the tokens; the kit's own sheet says when a label turns.
const stylesheets = ["src/app/styles/tokens.css", "src/components/charts/charts.css"].map((path) => readFileSync(path, "utf8"));

const SETS = {
  regime: REGIME_CLASSES.map((entry) => entry.color),
  categorical: CHART_CATEGORICAL,
  party: CHART_PARTY,
  region: Object.values(CONTINENT_COLORS),
  publisher: Object.values(PUBLISHER_COLORS),
  branch: Object.values(BRANCH_COLORS),
  system: Object.values(ELECTORAL_SYSTEM_COLORS),
  sequential: CHART_SEQUENTIAL,
  below: [CHART_DIVERGING[1], CHART_DIVERGING[0]],
  above: CHART_DIVERGING.slice(3),
} as const;

function themeColors(theme: Theme) {
  const tokens = readTokens(stylesheets, theme);
  const color = (reference: string) => readColor(tokens, reference.replace(/^var\(|\)$/g, ""));
  return { tokens, color, surfaces: ["--surface-page", "--surface-raised"].map(color) };
}

const toLinear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const pairsOf = <T,>(items: readonly T[]) => items.flatMap((a, i) => items.slice(i + 1).map((b) => [a, b] as const));
const neighboursOf = <T,>(items: readonly T[]) => items.slice(1).map((b, i) => [items[i], b] as const);

for (const theme of ["light", "dark"] as const) {
  const { tokens, color, surfaces } = themeColors(theme);

  test(`${theme}: every mark color, or the edge the kit gives a pale one, stands 3:1 off the page and off a card`, () => {
    // As charts.css works the edge out: the same hue, moved inside these two lightnesses.
    const [low, high] = ["--chart-edge-low", "--chart-edge-high"].map((name) => Number(tokens.get(name)));
    for (const reference of [...SETS.regime, ...SETS.categorical, ...SETS.party, ...SETS.region, ...SETS.publisher, ...SETS.branch, ...SETS.system, CHART_NEUTRAL, CHART_CONTEXT, CHART_SELECTED]) {
      assert.ok(inGamut(color(reference)), `${reference} is outside sRGB`);
      const seen = needsEdge(reference) ? withLightness(color(reference), low, high) : color(reference);
      for (const surface of surfaces) {
        const ratio = contrast(seen, surface);
        assert.ok(ratio >= 3, `${reference} has ${ratio.toFixed(2)}:1`);
      }
    }
  });

  test(`${theme}: every key in the dark reading stands 3:1 off it, and the first series are still told apart there`, () => {
    // The reading is dark in both themes, so its keys take the colors of the dark one, no darker than charts.css allows there.
    const lowest = Number(tokens.get("--chart-tip-low"));
    const tip = color("var(--surface-tip)");
    const dark = themeColors("dark").color;
    const inTip = (reference: string) => withLightness(dark(reference), lowest, 1);
    for (const reference of [...SETS.regime, ...SETS.categorical, ...SETS.party, ...SETS.region, ...SETS.publisher, ...SETS.branch, ...SETS.system, CHART_NEUTRAL, CHART_CONTEXT, CHART_SELECTED]) {
      const ratio = contrast(inTip(reference), tip);
      assert.ok(ratio >= 3, `${reference} has ${ratio.toFixed(2)}:1`);
    }
    for (const [a, b] of pairsOf(CHART_CATEGORICAL.slice(0, 4).map(inTip))) {
      assert.ok(difference(a, b) >= 15 && colorBlindDifference(a, b) >= 8, `${toHex(a)} and ${toHex(b)}`);
    }
  });

  test(`${theme}: any two regime classes can touch on a map and still be told apart`, () => {
    for (const [a, b] of pairsOf(SETS.regime.map(color))) {
      assert.ok(difference(a, b) >= 15);
      assert.ok(colorBlindDifference(a, b) >= 8);
    }
  });

  test(`${theme}: any two electoral systems can touch on a map, and none passes for a party of the diagrams beside it`, () => {
    const systems = SETS.system.map(color);
    for (const [a, b] of pairsOf(systems)) assert.ok(difference(a, b) >= 15 && colorBlindDifference(a, b) >= 8, `${toHex(a)} and ${toHex(b)}`);
    for (const party of CHART_PARTY.slice(0, 3).map(color)) {
      for (const system of systems) assert.ok(difference(party, system) >= 12, `${toHex(party)} and ${toHex(system)}`);
    }
  });

  test(`${theme}: any two branches of government, and any two publishers, look different`, () => {
    for (const set of [SETS.branch, SETS.publisher]) {
      for (const [a, b] of pairsOf(set.map(color))) assert.ok(difference(a, b) >= 8, `${toHex(a)} and ${toHex(b)}`);
    }
    for (const [a, b] of pairsOf(SETS.branch.map(color))) assert.ok(colorBlindDifference(a, b) >= 8, `${toHex(a)} and ${toHex(b)}`);
  });

  test(`${theme}: neighbouring series stay distinct, and the first four stay distinct in any order`, () => {
    for (const set of [SETS.categorical, SETS.party]) {
      const colors = set.map(color);
      for (const [a, b] of [...neighboursOf(colors), ...pairsOf(colors.slice(0, 4))]) {
        assert.ok(difference(a, b) >= 15);
        assert.ok(colorBlindDifference(a, b) >= 8);
      }
      for (const [a, b] of pairsOf(colors)) assert.ok(difference(a, b) >= 10, "two series look alike");
    }
  });

  test(`${theme}: ramps change lightness steadily in one direction and every point along them clears 3:1 off the page`, () => {
    const ramps = [CHART_SEQUENTIAL, CHART_DIVERGING.slice(0, 3), CHART_DIVERGING.slice(2)];
    for (const ramp of ramps) {
      const steps = neighboursOf(ramp.map((reference) => oklab(color(reference))[0])).map(([a, b]) => b - a);
      assert.ok(steps.every((step) => Math.abs(step) >= 0.06 && Math.sign(step) === Math.sign(steps[0])));
    }
    for (const reference of [...CHART_SEQUENTIAL, ...CHART_DIVERGING]) {
      assert.ok(inGamut(color(reference)), `${reference} is outside sRGB`);
      for (const surface of surfaces) {
        const ratio = contrast(color(reference), surface);
        assert.ok(ratio >= 3, `${reference} has ${ratio.toFixed(2)}:1`);
      }
    }
    // Check interpolated midpoints between every adjacent stop so the whole continuous ramp holds 3:1.
    for (const ramp of [CHART_SEQUENTIAL, CHART_DIVERGING]) {
      for (const [aRef, bRef] of neighboursOf(ramp)) {
        const a = color(aRef);
        const b = color(bRef);
        for (const t of [0.25, 0.5, 0.75]) {
          const mix = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as const;
          for (const surface of surfaces) {
            const ratio = contrast(mix, surface);
            assert.ok(ratio >= 3, `${aRef}..${bRef} @ ${t} has ${ratio.toFixed(2)}:1`);
          }
        }
      }
    }
  });

  test(`${theme}: the two tints lead into the ramp, and ink reads on them`, () => {
    const steps = [...CHART_TINTS, CHART_SEQUENTIAL[0]].map((reference) => oklab(color(reference))[0]);
    const page = oklab(surfaces[0])[0];
    assert.ok(Math.abs(steps[0] - page) >= 0.04 && Math.abs(steps[1] - page) > Math.abs(steps[0] - page) && Math.abs(steps[2] - page) > Math.abs(steps[1] - page));
    for (const tint of CHART_TINTS) assert.ok(contrast(color("var(--ink-1)"), color(tint)) >= 7, tint);
  });

  test(`${theme}: the two sides of a diverging scale weigh the same, so neither reads as the good one`, () => {
    const lightness = CHART_DIVERGING.map((reference) => oklab(color(reference))[0]);
    assert.ok(Math.abs(lightness[0] - lightness[4]) <= 0.03 && Math.abs(lightness[1] - lightness[3]) <= 0.03);
  });

  test(`${theme}: a label printed on any filled mark is readable`, () => {
    const lightness = (name: string) => Number(tokens.get(name));
    const grey = (value: number) => [value ** 3, value ** 3, value ** 3] as const;
    for (const reference of [...SETS.regime, ...SETS.categorical, ...SETS.publisher, ...SETS.branch, ...SETS.system, ...CHART_SEQUENTIAL, CHART_NEUTRAL, CHART_SELECTED]) {
      // The rule for `.chart-label[data-on-fill]` in charts.css.
      const dark = oklab(color(reference))[0] < lightness("--chart-ink-turn");
      const ratio = contrast(grey(lightness(dark ? "--chart-ink-high" : "--chart-ink-low")), color(reference));
      assert.ok(ratio >= 4.5, `${reference} reaches only ${ratio.toFixed(2)}:1`);
    }
  });

  test(`${theme}: an interval band shows on the page and never hides the value drawn on it`, () => {
    for (const surface of surfaces) assert.ok(contrast(color(CHART_INTERVAL), surface) >= 1.8);
    for (const value of [CHART_NEUTRAL, CHART_SELECTED]) assert.ok(contrast(color(value), color(CHART_INTERVAL)) >= 2.4);
  });

  test(`${theme}: the kept validator reports describe the colors in use`, () => {
    for (const run of validation.runs.filter((candidate) => candidate.theme === theme)) {
      const validated = SETS[run.set as keyof typeof SETS].slice(0, run.colors.length);
      assert.deepEqual(validated.map((name) => toHex(color(name))), run.colors, `${run.set}: run the validator again`);
      assert.equal(run.passed, true);
    }
  });
}

test("every party slot steps aside for a sourced color that looks like it, in either theme", () => {
  for (const theme of ["light", "dark"] as const) {
    const { color } = themeColors(theme);
    for (const slot of CHART_PARTY) {
      const free = partySlotsBeside([toHex(color(slot))]);
      assert.ok(!free.includes(slot), `${slot}, ${theme}`);
      assert.ok(free.length >= 5, `${slot} takes too many others with it`);
    }
  }
  assert.deepEqual(partySlotsBeside([undefined, CHART_PARTY[2]]), CHART_PARTY.filter((slot) => slot !== CHART_PARTY[2]));
});

test("a color from a source stands 3:1 off both pages, by itself, by its edge, or lifted whole", () => {
  assert.ok(needsEdge("#ffed00") && needsEdge("var(--party-2)"));
  assert.ok(!needsEdge("var(--party-1)") && !needsEdge("#1a73c8") && !needsEdge(undefined));
  const registered = [...new Set(readFileSync("src/lib/data/party-color-registry.json", "utf8").match(/#[\da-f]{6}\b/gi))];
  assert.ok(registered.includes("#6F2236"), "MORENA, the darkest that is drawn large");
  for (const theme of ["light", "dark"] as const) {
    const { tokens, surfaces } = themeColors(theme);
    const [low, high, lifted] = ["--chart-edge-low", "--chart-edge-high", "--chart-lifted"].map((name) => Number(tokens.get(name)));
    for (const recorded of [...registered, "#000000", "#0b2a6f", "#e3000f", "#ffffff"]) {
      const own = [1, 3, 5].map((at) => toLinear(parseInt(recorded.slice(at, at + 2), 16) / 255)) as [number, number, number];
      // On a dark page a mark under the lowest edge is lifted whole.
      const swallowed = oklab(own)[0] < low;
      const seen = !needsEdge(recorded) ? own : swallowed ? withLightness(own, lifted, lifted) : withLightness(own, low, high);
      for (const surface of surfaces) assert.ok(contrast(seen, surface) >= 3, `${recorded}, ${theme}: ${contrast(seen, surface).toFixed(2)}:1`);
    }
  }
});

test("an entity keeps its color when others are filtered out or sorted differently", () => {
  const all = assignColors(["uruguay", "chile", "peru"]);
  const visible = ["peru", "uruguay"].map((key) => all.colorOf(key));
  assert.deepEqual(visible, [CHART_CATEGORICAL[2], CHART_CATEGORICAL[0]]);
});

test("changing the set repaints none of the entities that stay", () => {
  const before = assignColors(["uruguay", "chile", "peru"]);
  const after = assignColors(["peru", "chile", "brazil"], { previous: before });
  assert.equal(after.colorOf("chile"), before.colorOf("chile"));
  assert.equal(after.colorOf("peru"), before.colorOf("peru"));
  assert.equal(after.colorOf("brazil"), CHART_CATEGORICAL[0]);
});

test("a ninth entity gets no invented hue", () => {
  const names = Array.from({ length: 10 }, (_, i) => `party ${i}`);
  const assigned = assignColors(names, { slots: CHART_PARTY });
  assert.deepEqual(assigned.overflow, ["party 8", "party 9"]);
  assert.equal(assigned.colorOf("party 9"), CHART_CONTEXT);
  assert.equal(new Set(assigned.colored.map((key) => assigned.colorOf(key))).size, 8);
});

test("a publisher has one color wherever it is named, and an unlisted one has none", () => {
  assert.equal(publisherColor("World Bank WDI"), PUBLISHER_COLORS["World Bank"]);
  assert.equal(publisherColor("V-Dem"), PUBLISHER_COLORS["V-Dem"]);
  assert.equal(publisherColor("National statistics office"), CHART_CONTEXT);
});

test("the UN and its development programme are two publishers, however they sign", () => {
  assert.equal(publisherColor("UN"), publisherColor("United Nations"));
  assert.equal(publisherColor("UN Statistics Division"), PUBLISHER_COLORS["United Nations"]);
  assert.equal(publisherColor("United Nations Development Programme"), publisherColor("UNDP"));
  assert.notEqual(publisherColor("UNDP"), publisherColor("United Nations"));
  assert.equal(publisherColor("UNESCO UIS"), CHART_CONTEXT);
});

test("rampColor maps sequential linear, log, and diverging values smoothly in OKLab", () => {
  assert.equal(sequentialColor(0), CHART_SEQUENTIAL[0]);
  assert.equal(sequentialColor(1), CHART_SEQUENTIAL[4]);
  assert.match(sequentialColor(0.37), /^color-mix\(in oklab, var\(--seq-2\) \d+%, var\(--seq-3\)\)$/);
  assert.equal(rampColor(1_000, { ramp: "sequential", domain: [1_000, 1_000_000_000], powers: true }), CHART_SEQUENTIAL[0]);
  assert.equal(rampColor(1_000_000, { ramp: "sequential", domain: [1_000, 1_000_000_000], powers: true }), CHART_SEQUENTIAL[2]);
  assert.equal(rampColor(1_000_000_000, { ramp: "sequential", domain: [1_000, 1_000_000_000], powers: true }), CHART_SEQUENTIAL[4]);
  assert.equal(continentColor("Africa"), CONTINENT_COLORS.Africa);
  assert.equal(continentColor(null), CHART_CONTEXT);
});

test("diverging ramp leaves neutral quickly, separates -0.3 and +0.3, and peaks near p90", () => {
  const domain: readonly [number, number] = [-14, 40];
  // Realistic growth/inflation spread whose p90 distance from 0 is ~8.
  const sample = [-14, -6.6, -2, -0.3, 0, 0.3, 1, 2.5, 3.4, 5, 8, 10, 40];
  const reach = divergingReach(sample, domain, 0);
  assert.ok(reach >= 7 && reach <= 11, `expected p90 reach near 8-10, got ${reach}`);

  assert.equal(divergingColor(0, domain, 0, reach), CHART_DIVERGING[2]);
  // -0.3 and +0.3 take opposite arms and are clearly distinct.
  const negSmall = divergingColor(-0.3, domain, 0, reach);
  const posSmall = divergingColor(0.3, domain, 0, reach);
  assert.match(negSmall, /var\(--below-1\)/);
  assert.match(posSmall, /var\(--above-1\)/);
  assert.notEqual(negSmall, posSmall);
  // 1 is already clear violet/orange (near or at mid-step); 3.4 deepens toward outer step.
  assert.match(divergingColor(1, domain, 0, reach), /var\(--above-1\)/);
  assert.match(divergingColor(3.4, domain, 0, reach), /var\(--above-1\).*var\(--above-2\)/);
  // 10 and both ends reach the strongest outer color.
  assert.equal(divergingColor(10, domain, 0, reach), CHART_DIVERGING[4]);
  assert.equal(divergingColor(40, domain, 0, reach), CHART_DIVERGING[4]);
  assert.equal(divergingColor(-14, domain, 0, reach), CHART_DIVERGING[0]);

  // Axis-true legend gradient carries the neutral reference at 0 along [-14, 40].
  const grad = divergingGradient(domain, { center: 0, reach });
  assert.match(grad, /^linear-gradient\(in oklab to right,/);
  assert.match(grad, /var\(--reference\) 25\.9%/);
});
