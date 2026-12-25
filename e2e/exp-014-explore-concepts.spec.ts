/**
 * EXP-014 — preserve the rejected concept study as historical evidence.
 *
 * The three 2026-07-18 directions are no longer live design-system options:
 * the owner rejected all three on 2026-07-25. Their twelve dated browser
 * captures remain the record. The menus readers use are covered by EXP-015.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { test, expect, VIEWPORTS } from "./harness/fixtures";

const DESKTOP = VIEWPORTS.find((viewport) => viewport.name === "desktop")!;
const MOBILE = VIEWPORTS.find((viewport) => viewport.name === "small-mobile")!;
const HISTORICAL_CAPTURE_DIR = join(
  process.cwd(),
  "plan/evidence/EXP-014/mockups",
);
const CONCEPT_IDS = [
  "typography-first-scholarly-index",
  "emblem-led-compact-menu",
  "editorial-mega-menu",
] as const;
const HISTORICAL_CAPTURE_NAMES = CONCEPT_IDS.flatMap((concept) =>
  [DESKTOP.name, MOBILE.name].flatMap((viewport) =>
    (["light", "dark"] as const).map(
      (theme) => `2026-07-18-${concept}-${viewport}-${theme}.png`,
    ),
  ),
).sort();
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

test("the twelve rejected EXP-014 browser captures remain intact as historical evidence", () => {
  const actualCaptureNames = readdirSync(HISTORICAL_CAPTURE_DIR)
    .filter((name) => name.endsWith(".png"))
    .sort();
  expect(actualCaptureNames).toEqual(HISTORICAL_CAPTURE_NAMES);

  for (const name of HISTORICAL_CAPTURE_NAMES) {
    const bytes = readFileSync(join(HISTORICAL_CAPTURE_DIR, name));
    expect(
      bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE),
      name,
    ).toBe(true);
    expect(bytes.readUInt32BE(16), `${name} width`).toBeGreaterThan(0);
    expect(bytes.readUInt32BE(20), `${name} height`).toBeGreaterThan(0);
  }
});
