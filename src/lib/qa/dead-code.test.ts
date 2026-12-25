import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { readSource } from "../../../scripts/design-gate";
import { readRegistry } from "@/lib/design/registry-source";
import { compareDeadCode, findDeadCode, onlyInGallery, type DeadCodeBaseline } from "./dead-code";
import { buildModuleGraph, readModuleGraph, siteModules } from "./module-graph";

const graph = buildModuleGraph(
  new Map([
    [
      "src/app/page.tsx",
      'import { Hero } from "@/components/Hero";\nimport type { Tone } from "@/lib/tone";\nexport default function Page() { return Hero; }\n',
    ],
    [
      "src/components/Hero.tsx",
      'export const Hero = helper();\nexport function helper() { return import("./Late"); }\nexport const leftover = 1;\n',
    ],
    ["src/components/Late.tsx", "export default function Late() {}\nexport const anything = 1;\n"],
    ["src/components/Orphan.tsx", 'import "./OrphanChild";\nexport const Orphan = 1;\n'],
    ["src/components/OrphanChild.tsx", "export const OrphanChild = 1;\n"],
    ["src/components/Orphan.test.tsx", 'import { Orphan } from "./Orphan";\nvoid Orphan;\n'],
    ["src/lib/tone.ts", 'export type Tone = "calm";\nexport type Mood = "loud";\n'],
    [
      "scripts/run-all.ts",
      'spawn("tsx", ["--test-reporter=./scripts/reporter.ts", "scripts/child.ts"]);\n',
    ],
    ["scripts/reporter.ts", "export default function report() {}\n"],
    ["scripts/child.ts", "export {};\n"],
    ["scripts/forgotten.ts", "export {};\n"],
  ]),
);

test("finds modules nothing reaches, even when a test or another dead module imports them", () => {
  assert.deepEqual(findDeadCode(graph, { all: "tsx scripts/run-all.ts" }), {
    modules: [
      "scripts/forgotten.ts",
      "src/components/Orphan.tsx",
      "src/components/OrphanChild.tsx",
    ],
    exports: ["src/components/Hero.tsx#leftover", "src/lib/tone.ts#Mood"],
  });
});

test("the site reaches lazy imports but not scripts or orphans", () => {
  assert.deepEqual([...siteModules(graph)].sort(), [
    "src/app/page.tsx",
    "src/components/Hero.tsx",
    "src/components/Late.tsx",
    "src/lib/tone.ts",
  ]);
});

test("an index file and /design-system are not users: what only they name is found", () => {
  const files = new Map([
    ["src/app/page.tsx", 'import { Used, Renamed } from "@/components/charts";\nimport * as all from "@/components/marks";\nexport default () => [Used, Renamed, all];\n'],
    ["src/app/design-system/registry/charts.tsx", 'import { Used, Shown } from "@/components/charts";\nvoid [Used, Shown];\n'],
    ["src/app/design-system/page.tsx", 'import "./registry/charts";\nexport default () => null;\n'],
    ["src/components/charts/index.ts", 'export { Used, Shown, Forgotten } from "./forms";\nexport { Second as Renamed } from "./second";\nexport * from "./third";\n'],
    ["src/components/charts/forms.tsx", "export const Used = 1;\nexport const Shown = 2;\nexport const Forgotten = 3;\n"],
    ["src/components/charts/second.tsx", "export const Second = 1;\n"],
    ["src/components/charts/third.tsx", "export const Third = 1;\n"],
    ["src/components/marks/index.ts", 'export { Dot } from "./dot";\n'],
    ["src/components/marks/dot.tsx", "export const Dot = 1;\n"],
    ["src/components/charts/forms.test.ts", 'import { Shown } from ".";\nvoid Shown;\n'],
  ]);
  const barrels = buildModuleGraph(files);
  assert.deepEqual(findDeadCode(barrels, {}).exports, [
    "src/components/charts/forms.tsx#Forgotten",
    "src/components/charts/index.ts#Forgotten",
    "src/components/charts/third.tsx#Third",
  ]);
  const part = (name: string, file: string) => ({ name, file: `src/components/charts/${file}.tsx` });
  assert.deepEqual(onlyInGallery(barrels, [part("Used", "forms"), part("Shown", "forms"), part("Second", "second")]), ["src/components/charts/forms.tsx#Shown"]);
});

test("new dead code fails while a baseline entry that came back to life only asks to be removed", () => {
  assert.deepEqual(
    compareDeadCode(
      { modules: ["src/old.ts", "src/new.ts"], exports: ["src/a.ts#fresh"] },
      { modules: { "src/old.ts": "kept", "src/used-again.ts": "kept" }, exports: ["src/a.ts#gone"] },
    ),
    {
      added: { modules: ["src/new.ts"], exports: ["src/a.ts#fresh"] },
      resolved: { modules: ["src/used-again.ts"], exports: ["src/a.ts#gone"] },
    },
  );
});

test("the repository has no dead code outside the baseline", () => {
  const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));
  const baseline = readJson("scripts/dead-code-baseline.json") as DeadCodeBaseline;
  const repository = readModuleGraph(process.cwd());
  const found = findDeadCode(repository, readJson("package.json").scripts);
  assert.deepEqual(
    onlyInGallery(repository, readRegistry(readSource())),
    Object.keys(baseline.waiting ?? {}).sort(),
    "a part only /design-system uses is deleted, or listed under `waiting` with its page",
  );
  assert.deepEqual(
    compareDeadCode(found, baseline).added,
    { modules: [], exports: [] },
    "delete the new dead code, or see scripts/validate-dead-code.ts",
  );
  for (const [file, reason] of Object.entries(baseline.modules)) {
    assert.ok(reason.length > 10, `${file} needs a reason to stay`);
  }
});
