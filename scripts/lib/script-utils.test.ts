import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
  fail,
  loadLocalEnv,
  maskComments,
  requireFragments,
  sha256File,
  sha256Hex,
  walkFiles,
} from "./script-utils";

function withTempDir(run: (dir: string) => void): void {
  const dir = mkdtempSync(path.join(tmpdir(), "civica-script-utils-"));
  try {
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("loadLocalEnv loads unset variables without overriding explicit values", () => {
  withTempDir((dir) => {
    const envPath = path.join(dir, ".env.local");
    writeFileSync(
      envPath,
      [
        "DATABASE_URL=postgres://from-file/prod",
        "OTHER_VAR=from-file",
        "STAGING_VAR=from-file-staging",
      ].join("\n"),
      "utf8",
    );

    const emptyExplicit: Record<string, string | undefined> = {
      DATABASE_URL: "",
      STAGING_VAR: "postgres://explicit-staging",
    };
    loadLocalEnv(envPath, emptyExplicit);
    assert.equal(emptyExplicit.DATABASE_URL, "");
    assert.equal(emptyExplicit.STAGING_VAR, "postgres://explicit-staging");
    assert.equal(emptyExplicit.OTHER_VAR, "from-file");

    const unset: Record<string, string | undefined> = {};
    loadLocalEnv(envPath, unset);
    assert.equal(unset.DATABASE_URL, "postgres://from-file/prod");
    assert.equal(unset.OTHER_VAR, "from-file");

    const missingPath = path.join(dir, "does-not-exist.env");
    const intact: Record<string, string | undefined> = { DATABASE_URL: "" };
    loadLocalEnv(missingPath, intact);
    assert.equal(intact.DATABASE_URL, "");
  });
});

test("sha256Hex and sha256File hash content deterministically", () => {
  assert.equal(
    sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  withTempDir((dir) => {
    const file = path.join(dir, "sample.txt");
    writeFileSync(file, "civica", "utf8");
    assert.equal(sha256File(file), sha256Hex("civica"));
  });
});

test("walkFiles honors extensions, skipDirs, and exclude", () => {
  withTempDir((dir) => {
    mkdirSync(path.join(dir, "sub"));
    mkdirSync(path.join(dir, "skip"));
    writeFileSync(path.join(dir, "a.ts"), "");
    writeFileSync(path.join(dir, "a.test.ts"), "");
    writeFileSync(path.join(dir, "b.md"), "");
    writeFileSync(path.join(dir, "sub", "c.ts"), "");
    writeFileSync(path.join(dir, "skip", "d.ts"), "");

    const files = walkFiles(dir, {
      extensions: [".ts"],
      skipDirs: ["skip"],
      exclude: (name) => name.endsWith(".test.ts"),
    })
      .map((f) => path.relative(dir, f))
      .sort();

    assert.deepEqual(files, ["a.ts", path.join("sub", "c.ts")]);
  });
});

test("fail throws prefixed error message", () => {
  assert.throws(() => fail("check failed", "bad value"), /check failed: bad value/);
});

test("requireFragments checks presence and supports custom onMissing", () => {
  withTempDir((dir) => {
    writeFileSync(path.join(dir, "doc.txt"), "alpha\nbeta\n", "utf8");
    assert.equal(requireFragments("doc.txt", ["alpha", "beta"], { root: dir }), "alpha\nbeta\n");
    assert.throws(
      () => requireFragments("doc.txt", ["alpha", "gamma"], { root: dir }),
      /doc\.txt is missing gamma/,
    );
    const missing: string[] = [];
    requireFragments("doc.txt", ["gamma", "delta"], {
      root: dir,
      onMissing: (m) => missing.push(m),
    });
    assert.deepEqual(missing, ["doc.txt is missing gamma", "doc.txt is missing delta"]);
  });
});

test("maskComments blanks comments while preserving strings, templates, and newlines", () => {
  const input = [
    "// line comment",
    "const a = '// not a comment';",
    "const b = /* block */ `UPDATE t SET x = '/* kept */'`;",
    "/* multi",
    "   line */ const c = \"escaped \\\"quote\\\" // kept\";",
  ].join("\n");
  const masked = maskComments(input);
  assert.equal(masked.split("\n").length, input.split("\n").length);
  assert.equal(masked.includes("line comment"), false);
  assert.equal(masked.includes("block"), false);
  assert.equal(masked.includes("multi"), false);
  assert.ok(masked.includes("'// not a comment'"));
  assert.ok(masked.includes("`UPDATE t SET x = '/* kept */'`"));
  assert.ok(masked.includes('"escaped \\"quote\\" // kept"'));
});
