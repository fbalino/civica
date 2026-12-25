import assert from "node:assert/strict";
import test from "node:test";

import { NEEDS_ACCESS, planValidators, sortValidators } from "./validator-plan";

test("a validator is a gate, a weekly check, or named with what it needs", () => {
  assert.deepEqual(
    sortValidators(
      {
        prebuild: "npm run validate:env -- --context=build",
        build: "npm run validate:chained && next build",
        "validate:chained": "npm run --silent validate:child && tsx a.ts",
        "validate:child": "tsx b.ts",
        "validate:env": "tsx c.ts",
        "validate:env:live": "tsx c.ts --live",
        "validate:in-workflow": "tsx d.ts",
        "validate:forgotten": "tsx e.ts",
        "validate:research": "tsx f.ts",
        "generate:other": "tsx g.ts",
      },
      "run: npm run validate:in-workflow",
      { "validate:research": "the research inputs" },
    ),
    {
      gates: ["validate:chained", "validate:child", "validate:env", "validate:in-workflow"],
      scheduled: ["validate:forgotten"],
      needsAccess: [
        { name: "validate:env:live", needs: "a database URL" },
        { name: "validate:research", needs: "the research inputs" },
      ],
    },
  );
});

test("the exceptions name commands that exist and that no gate already runs", () => {
  const listed = planValidators(process.cwd()).needsAccess.map(({ name }) => name);
  assert.deepEqual(
    Object.keys(NEEDS_ACCESS).filter((name) => !listed.includes(name)),
    [],
  );
});
