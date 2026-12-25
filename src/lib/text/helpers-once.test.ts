import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { REGIONS, regionOf } from "@/lib/jurisdictions/regions";
import { capital, lowerFirst } from "./case";
import { plural } from "./plural";

/** Where each small helper stands. A copy elsewhere drifts from it. */
const HOMES: readonly { helper: string; home: string; copy: RegExp }[] = [
  { helper: "capital", home: "src/lib/text/case.ts", copy: /=> *(?:`\$\{)?(\w+)\.charAt\(0\)\.toUpperCase\(\)(?: \+ |\}\$\{)\1\.slice\(1\)(?:\}`)?;/ },
  { helper: "lowerFirst", home: "src/lib/text/case.ts", copy: /=> *(?:`\$\{)?(\w+)\.charAt\(0\)\.toLowerCase\(\)(?: \+ |\}\$\{)\1\.slice\(1\)(?:\}`)?;/ },
  { helper: "plural", home: "src/lib/text/plural.ts", copy: /=> *`\$\{(\w+)\} \$\{\w+\}\$\{\1 === 1 \? "" : "s"\}`;/ },
  { helper: "resultRows", home: "src/lib/db/rows.ts", copy: /function (?:resultRows|queryRows)\(result: unknown\)/ },
  { helper: "regionOf", home: "src/lib/jurisdictions/regions.ts", copy: /"South America": "Americas"|case "South America":|\["North America", "South America"\]/ },
];

test("a small helper is written once", () => {
  for (const { helper, home, copy } of HOMES) {
    const copies = globSync("src/**/*.{ts,tsx}").filter((file) => file !== home && !file.endsWith(".test.ts") && copy.test(readFileSync(file, "utf8")));
    assert.deepEqual(copies, [], `import ${helper} from ${home}`);
  }
});

test("a copy of a helper is recognized however it is written", () => {
  const [upper, lower, count] = HOMES.map(({ copy }) => copy);
  assert.match("const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);", upper);
  assert.match("const cap = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;", upper);
  assert.match("const low = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);", lower);
  assert.match('const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;', count);
});

test("the helpers keep the rest of the text and group thousands", () => {
  assert.equal(capital("élysée Palace"), "Élysée Palace");
  assert.equal(capital(""), "");
  assert.equal(lowerFirst("Term over, per CIA"), "term over, per CIA");
  assert.equal(lowerFirst("UN projection made in 2024"), "UN projection made in 2024");
  assert.equal(plural(1, "vote"), "1 vote");
  assert.equal(plural(1204, "country", "countries"), "1,204 countries");
});

test("a stored continent has one region, and an unknown one none", () => {
  assert.deepEqual(["North America", "South America", "Africa", "Antarctica"].map(regionOf), ["Americas", "Americas", "Africa", "Oceania"]);
  assert.ok(REGIONS.every((region) => region === "Americas" || regionOf(region) === region));
  assert.equal(regionOf(null), null);
  assert.equal(regionOf("Atlantis"), null);
});
