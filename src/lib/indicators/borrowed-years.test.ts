import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { buildIndicatorHistorySeries } from "@/lib/db/queries-indicators";
import { archivedRun } from "@/lib/governance-change/query";
import { COUNTRIES_WITH_BORROWED_YEARS, isBorrowed } from "./borrowed-years";

const LIBDEM = { sourceId: "vdem", indicator: "v2x_libdem" };
/** Made-up values: V-Dem's own are not in this repository. */
const row = (year: number, of: { sourceId: string; indicator: string } = LIBDEM) =>
  ({ ...of, dimension: "democratic_quality", nativeMin: 0, nativeMax: 1, isInverted: false, year, value: 0.5, valueStatus: "observed", valueStatusReason: null, upstreamRelease: "sample", artifactHash: "sample", artifactKind: "sample", temporalCoverage: "sample", licenseUrl: "sample", transformationId: "sample", substitutionReason: null, methodVersion: "sample" }) as const;
const years = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("South Sudan's history begins where V-Dem codes South Sudan, not with Sudan's or Egypt's values", () => {
  const [series] = buildIndicatorHistorySeries(years(1821, 2025).map((year) => row(year)), "SSD");
  // 1885 to 1899: the file has no value there, and the rows of this test are not borrowed.
  assert.deepEqual(series.points.filter(({ year }) => year >= 1900).map(({ year }) => year), years(2011, 2025));
  const [run] = archivedRun({ name: "South Sudan", slug: "south-sudan", iso3: "SSD", years: years(1900, 2025), values: years(1900, 2025) }, LIBDEM);
  assert.deepEqual([run.firstYear, run.values.length, run.values[0]], [2011, 15, 2011]);
});

test("a country that was coded, absorbed, and coded again keeps both of its own runs, with a hole between", () => {
  const [run] = archivedRun({ name: "Estonia", slug: "estonia", iso3: "EST", years: years(1900, 2025), values: years(1900, 2025) }, LIBDEM);
  assert.equal(run.firstYear, 1918);
  assert.deepEqual(run.values.slice(21, 23), [1939, null]);
  assert.equal(run.values[1990 - 1918], 1990);
});

test("only V-Dem's index is touched, and only in the countries on the list", () => {
  assert.equal(isBorrowed({ sourceId: "worldbank_wgi", indicator: "rl.est", iso3: "SSD", year: 2000 }), false);
  assert.equal(isBorrowed({ ...LIBDEM, iso3: "URY", year: 1900 }), false);
  assert.equal(isBorrowed({ ...LIBDEM, iso3: null, year: 1900 }), false);
  assert.equal(COUNTRIES_WITH_BORROWED_YEARS.length, 40);
});

test("a page that would read the stored series by another way is found here", () => {
  const files = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(directory, entry.name)) : /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [join(directory, entry.name)] : []));
  const root = new URL("../../", import.meta.url).pathname;
  const readers = files(root).filter((file) => /\bindicatorHistory\.value\b/.test(readFileSync(file, "utf8"))).map((file) => file.slice(root.length)).sort();
  assert.deepEqual(readers, ["lib/db/queries-indicators.ts", "lib/governance-change/query.ts"]);
});
