import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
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

/** A JSON file this large is a catalogue. A page reads what it needs of it on the server. */
const CATALOGUE_BYTES = 20_000;
/** Drawn whole by the component that carries it. Each needs its reason. */
const DRAWN_WHOLE: Readonly<Record<string, string>> = {
  "src/lib/constitute/topic-taxonomy.generated.json":
    "The topic list of a constitution shows every topic.",
};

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
      (file) => /\.(?:tsx?|json)$/.test(file) && existsSync(file),
    ) ?? null
  );
}

const owned = loadRepositoryOwnedFiles(process.cwd());
assert.ok(owned, "repository files were listed");
const files = [...owned].filter(
  (file) => /^src\/.+\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
);
const sources = new Map(files.map((file) => [file, readFileSync(file, "utf8")]));
const { edges } = buildImportGraph(
  files
    // A server action is a remote call from the browser, not bundled code.
    .filter((file) => directive(sources.get(file)!) !== "use server")
    .map((file) => inspectSourceModule(file, sources.get(file)!)),
  resolveImport,
);
const clients = files.filter(
  (file) => directive(sources.get(file)!) === "use client",
);

/** The shortest way from each browser component to one of `targets`, for the ones that have any. */
const reach = (targets: ReadonlySet<string>) =>
  clients.flatMap((file) => {
    const witness = shortestDependencyPath(edges, [file], targets);
    return witness ? [witness.join(" -> ")] : [];
  });

test("browser code never imports the database client or schema", () => {
  assert.ok(clients.length > 50, "client modules were found");
  assert.deepEqual(reach(DATABASE_MODULES), []);
});

test("browser code never carries a whole catalogue", () => {
  const catalogues = new Set(
    [...owned].filter(
      (file) => /^(?:src|data)\/.+\.json$/.test(file) && statSync(file).size > CATALOGUE_BYTES && !DRAWN_WHOLE[file],
    ),
  );
  assert.ok(
    catalogues.has("src/lib/data/country-galleries.generated.json"),
    "the photographs of every country were found",
  );
  assert.deepEqual(reach(catalogues), []);
});
