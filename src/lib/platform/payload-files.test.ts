import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { SCRIPT_BUDGETS, scriptBudgetErrors } from "./payload-budget";
import { measureBuildDirectory, measurePageScripts } from "./payload-files";

/** A build folder with the given files, each as many bytes as it says. */
function build(routes: readonly string[], files: Readonly<Record<string, number>>): string {
  const folder = mkdtempSync(path.join(tmpdir(), "civica-build-"));
  const manifest = Object.fromEntries(routes.map((route) => [route, { dataRoute: /\.\w+$/.test(route) ? null : `${route === "/" ? "/index" : route}.rsc` }]));
  writeFileSync(path.join(folder, "prerender-manifest.json"), JSON.stringify({ routes: manifest }));
  for (const [file, bytes] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    writeFileSync(path.join(folder, file), "x".repeat(bytes));
  }
  return folder;
}

const HASH = "8a5edab282632443219e051e4ade2d1d5bbc671c781051bf1437897cbdfea0f1";
const OTHER = "2c624232cdd221771294dfbb310aca000a0df6ac8b66b696d90ef06fdefb64a3";

test("pages are measured where a plain build keeps them", () => {
  const folder = build(["/", "/glossary", "/sitemap.xml"], {
    "server/app/index.html": 40, "server/app/index.rsc": 10,
    "server/app/glossary.html": 30, "server/app/glossary.rsc": 5,
    "server/app/sitemap.xml.body": 99,
  });
  assert.deepEqual(measureBuildDirectory(folder), { measured: [{ path: "/", html: 40, rsc: 10 }, { path: "/glossary", html: 30, rsc: 5 }], unmeasured: [] });
});

test("pages are measured where a build with a deployment adapter keeps them, under a hash of their source", () => {
  const folder = build(["/", "/country/methodology/reconciliation", "/sitemap.xml"], {
    [`server/route-cache/APP_PAGE/${HASH}/$/index.html`]: 41, [`server/route-cache/APP_PAGE/${HASH}/$/index.rsc`]: 11,
    [`server/route-cache/APP_PAGE/${OTHER}/$/country/methodology/reconciliation.html`]: 31,
    [`server/route-cache/APP_PAGE/${OTHER}/$/country/methodology/reconciliation.rsc`]: 6,
    [`server/route-cache/APP_ROUTE/${OTHER}/$/sitemap.xml.body`]: 99,
  });
  assert.deepEqual(measureBuildDirectory(folder), { measured: [{ path: "/", html: 41, rsc: 11 }, { path: "/country/methodology/reconciliation", html: 31, rsc: 6 }], unmeasured: [] });
});

test("a page in neither place has no size, which is not a size of zero", () => {
  const folder = build(["/glossary", "/terms"], { "server/app/glossary.html": 30, "server/app/glossary.rsc": 5, [`server/route-cache/APP_PAGE/${HASH}/$/terms.html`]: 30 });
  assert.deepEqual(measureBuildDirectory(folder), { measured: [{ path: "/glossary", html: 30, rsc: 5 }], unmeasured: ["/terms"] });
  assert.deepEqual(measureBuildDirectory(build(["/terms"], {})), { measured: [], unmeasured: ["/terms"] });
});

test("a folder without a manifest is no build", () => {
  assert.throws(() => measureBuildDirectory(mkdtempSync(path.join(tmpdir(), "civica-build-"))), /run `next build` first/);
});

test("the scripts of a page nobody has rendered are measured from the list beside it, each file once", () => {
  const { page, limit } = SCRIPT_BUDGETS[0];
  const folder = build([], { "static/chunks/a.js": 300, "static/chunks/b.js": 50, [`server/app/${page}/page.js`]: 1 });
  assert.equal(measurePageScripts(folder, page), null, "without the list there is no size");
  writeFileSync(
    path.join(folder, `server/app/${page}/page_client-reference-manifest.js`),
    `(globalThis.__RSC_MANIFEST ??= {})["/${page}/page"] = { entryJSFiles: { layout: ["static/chunks/a.js"], page: ["static/chunks/a.js", "static/chunks/b.js"] } };`,
  );
  assert.equal(measurePageScripts(folder, page), 350);
  assert.deepEqual(scriptBudgetErrors([{ page, bytes: 350 }]), []);
  assert.match(scriptBudgetErrors([{ page, bytes: limit + 1 }])[0], /over the .*-byte limit/);
});
