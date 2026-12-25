import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  buildImportGraph,
  inspectSourceModule,
  shortestDependencyPath,
} from "./validate-cache-consistency";
import { loadRepositoryOwnedFiles } from "./repository-owned-files";

const DATABASE_MODULES = new Set([
  "src/lib/db/index.ts",
  "src/lib/db/schema.ts",
]);

/** The leading directive of a module ("use client", "use server"), if any. */
function directive(source: string): string | null {
  return (
    /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["'](use \w+)["']/.exec(source)?.[1] ??
    null
  );
}

function resolveImport(fromFile: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? `src/${specifier.slice(2)}`
    : specifier.startsWith(".")
      ? path.posix.join(path.posix.dirname(fromFile), specifier)
      : null;
  if (!base) return null;
  return (
    [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find(
      (file) => /\.tsx?$/.test(file) && existsSync(file),
    ) ?? null
  );
}

test("browser code never imports the database client or schema", () => {
  const owned = loadRepositoryOwnedFiles(process.cwd());
  assert.ok(owned, "repository files were listed");
  const files = [...owned].filter(
    (file) => /^src\/.+\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
  );
  const sources = new Map(
    files.map((file) => [file, readFileSync(file, "utf8")]),
  );
  const modules = files
    // A server action is a remote call from the browser, not bundled code.
    .filter((file) => directive(sources.get(file)!) !== "use server")
    .map((file) => inspectSourceModule(file, sources.get(file)!));
  const { edges } = buildImportGraph(modules, resolveImport);
  const clients = files.filter(
    (file) => directive(sources.get(file)!) === "use client",
  );
  assert.ok(clients.length > 50, "client modules were found");
  assert.deepEqual(
    clients.flatMap((file) => {
      const witness = shortestDependencyPath(edges, [file], DATABASE_MODULES);
      return witness ? [witness.join(" -> ")] : [];
    }),
    [],
  );
});
