import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { findEnvOverrideViolations } from "./validate-env";

test("findEnvOverrideViolations flags live override: true and ignores comments, strings, and frozen scripts", () => {
  const root = mkdtempSync(path.join(tmpdir(), "civica-env-guard-"));
  try {
    mkdirSync(path.join(root, "scripts"), { recursive: true });
    writeFileSync(
      path.join(root, "scripts", "bad.ts"),
      'config({ path: ".env.local", override: true });\n',
    );
    writeFileSync(
      path.join(root, "scripts", "comment-only.ts"),
      '// config({ path: ".env.local", override: true });\n',
    );
    writeFileSync(
      path.join(root, "scripts", "string-guard.ts"),
      'const q = `ON \\"${t}\\"`;\nif (src.includes("override: true")) throw new Error("nope");\n',
    );
    writeFileSync(
      path.join(root, "scripts", "safe.ts"),
      'import { loadLocalEnv } from "./lib/script-utils";\nloadLocalEnv();\n',
    );
    writeFileSync(
      path.join(root, "scripts", "seed-elections.ts"),
      'config({ path: ".env.local", override: true });\n',
    );
    writeFileSync(
      path.join(root, "scripts", "ignored.test.ts"),
      'const fixture = { override: true };\n',
    );

    assert.deepEqual(findEnvOverrideViolations(root), ["scripts/bad.ts"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
