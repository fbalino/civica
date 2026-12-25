import assert from "node:assert/strict";
import test from "node:test";

import { compareWithBaseline, countLintMessages } from "./validate-lint";

test("errors and warnings are counted separately per file and rule", () => {
  const report = countLintMessages(
    [
      {
        filePath: "/repo/src/a.ts",
        messages: [
          { ruleId: "no-unused-vars", severity: 1 },
          { ruleId: "no-unused-vars", severity: 1 },
          { ruleId: "no-undef", severity: 2 },
          { ruleId: null, severity: 2 },
        ],
      },
    ],
    "/repo",
  );
  assert.deepEqual(report, {
    errors: { "src/a.ts\tno-undef": 1, "src/a.ts\tunknown": 1 },
    warnings: { "src/a.ts\tno-unused-vars": 2 },
  });
});

test("a new pair or a higher count is a regression; a lower count is not", () => {
  const result = compareWithBaseline(
    { "a.ts\trule": 3, "new.ts\trule": 1 },
    { "a.ts\trule": 2, "b.ts\trule": 1 },
  );
  assert.deepEqual(result.regressions, [
    "a.ts — rule (3, baseline 2)",
    "new.ts — rule (1, baseline 0)",
  ]);
  assert.deepEqual(result.improvements, ["b.ts — rule (0, baseline 1)"]);
});
