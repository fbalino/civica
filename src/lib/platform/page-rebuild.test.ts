import assert from "node:assert/strict";
import test from "node:test";

import type { PageRefreshReport, PageRefreshTarget } from "./page-refresh";
import {
  PAGE_FINGERPRINT_VERSION,
  countryPageKey,
  fingerprintsToStore,
  planPageRebuild,
  type CurrentFingerprints,
  type PageRebuildEntry,
  type StoredFingerprint,
} from "./page-rebuild-plan";
import { SITEMAP_PATH, parsePageRebuildForce, runPageRebuild } from "./page-rebuild";

const ORIGIN = "https://civicaatlas.org";
const JAPAN = "00000000-0000-4000-8000-000000000001";
const FRANCE = "00000000-0000-4000-8000-000000000002";

const TARGETS: PageRefreshTarget[] = [
  "/",
  "/rankings",
  "/country/japan",
  "/country/japan/civica-data",
  "/country/japan/constitution",
  "/constitution/japan",
  "/country/france",
  "/country/france/civica-data",
  "/country/france/constitution",
  "/constitution/france",
].map((path) => ({ url: `${ORIGIN}${path}`, path }));

function fingerprints(france = "f1"): CurrentFingerprints {
  return {
    shared: { profile: "g1", constitution: "i1" },
    countries: [
      { jurisdictionId: JAPAN, slug: "japan", profile: "j1", constitution: "c1" },
      { jurisdictionId: FRANCE, slug: "france", profile: france, constitution: "c1" },
    ],
  };
}

function storedAfter(state: CurrentFingerprints): Map<string, StoredFingerprint> {
  const plan = planPageRebuild(
    state,
    new Map(),
    new Set(TARGETS.map(({ path }) => path)),
  );
  return new Map(
    fingerprintsToStore(plan, new Set()).map(({ pageKey, fingerprint }) => [
      pageKey,
      { fingerprint, fingerprintVersion: PAGE_FINGERPRINT_VERSION },
    ]),
  );
}

function report(
  targets: readonly PageRefreshTarget[],
  unrefreshed: readonly string[] = [],
  skipped = 0,
): PageRefreshReport {
  const attempted = targets.length - skipped;
  return {
    targets: targets.length,
    attempted,
    refreshed: attempted - unrefreshed.length,
    failed: unrefreshed.length,
    skipped,
    durationMs: 1_000,
    failureStatuses: unrefreshed.length ? { "500": unrefreshed.length } : {},
    failedPaths: [...unrefreshed],
    unrefreshedPaths: [
      ...unrefreshed,
      ...targets.slice(attempted).map(({ path }) => path),
    ],
  };
}

function harness(options: {
  current: CurrentFingerprints;
  stored: Map<string, StoredFingerprint>;
  unrefreshed?: string[];
  /** Pages the time budget did not reach, from the end of the run. */
  skipped?: number;
}) {
  const calls = {
    invalidated: [] as string[],
    refreshed: [] as string[],
    stored: [] as PageRebuildEntry[],
    forgotten: [] as string[],
  };
  const deps = {
    readCurrent: async () => options.current,
    readStored: async () => options.stored,
    store: async (entries: readonly PageRebuildEntry[]) => {
      calls.stored.push(...entries);
    },
    forget: async (pageKeys: readonly string[]) => {
      calls.forgotten.push(...pageKeys);
    },
    invalidate: (path: string) => {
      calls.invalidated.push(path);
    },
    refresh: async (targets: readonly PageRefreshTarget[]) => {
      calls.refreshed.push(...targets.map((target) => target.path));
      return report(targets, options.unrefreshed, options.skipped);
    },
    log: { warn: () => {}, error: () => {} },
  };
  return { calls, deps };
}

test("unchanged fingerprints still rebuild the non-country pages every night", async () => {
  const { calls, deps } = harness({
    current: fingerprints(),
    stored: storedAfter(fingerprints()),
  });
  const run = await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps,
  });
  assert.equal(run.status, 200);
  assert.deepEqual(calls.refreshed.sort(), ["/", "/rankings", SITEMAP_PATH].sort());
  assert.ok(!calls.refreshed.some((path) => path.startsWith("/country/")));
});

test("unchanged countries are neither requested nor stored again", async () => {
  const { calls, deps } = harness({
    current: fingerprints(),
    stored: storedAfter(fingerprints()),
  });
  await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps,
  });
  assert.ok(!calls.refreshed.some((path) => path.startsWith("/country/")));
  assert.deepEqual(calls.stored, []);
});

test("one changed country rebuilds only its own pages plus the non-country pages", async () => {
  const { calls, deps } = harness({
    current: fingerprints("f2"),
    stored: storedAfter(fingerprints()),
  });
  const run = await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps,
  });
  assert.equal(run.status, 200);
  assert.deepEqual(calls.refreshed.sort(), [
    "/",
    "/country/france",
    "/country/france/civica-data",
    "/country/france/constitution",
    "/rankings",
    SITEMAP_PATH,
  ].sort());
  // Nothing is marked stale, so no visit can trigger a rebuild.
  assert.deepEqual(calls.invalidated, []);
  assert.deepEqual(
    calls.stored.map(({ pageKey }) => pageKey).sort(),
    [countryPageKey("france")],
  );
});

test("a dry run lists the countries to rebuild without requesting or storing", async () => {
  const { calls, deps } = harness({
    current: fingerprints("f2"),
    stored: storedAfter(fingerprints()),
  });
  const run = await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: true,
    force: { kind: "none" },
    deps,
  });
  assert.equal(run.status, 200);
  assert.deepEqual(run.body.rebuildCountries, [
    { slug: "france", group: "profile", reason: "changed" },
  ]);
  assert.equal(run.body.pagesToRefresh, 6);
  assert.deepEqual(calls.invalidated, []);
  assert.deepEqual(calls.refreshed, []);
  assert.deepEqual(calls.stored, []);
});

test("a failed page keeps its group's previous fingerprint", async () => {
  const { calls, deps } = harness({
    current: fingerprints("f2"),
    stored: storedAfter(fingerprints()),
    unrefreshed: ["/country/france/civica-data"],
  });
  const run = await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps,
  });
  // One failed page of six exceeds the 1% failure threshold.
  assert.equal(run.status, 502);
  assert.deepEqual(calls.stored, []);
});

test("forcing one country rebuilds it; an unknown slug is rejected before any work", async () => {
  const forced = harness({
    current: fingerprints(),
    stored: storedAfter(fingerprints()),
  });
  const run = await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: parsePageRebuildForce("japan"),
    deps: forced.deps,
  });
  assert.equal(run.status, 200);
  assert.deepEqual(forced.calls.refreshed.sort(), [
    "/country/japan",
    "/country/japan/civica-data",
    "/country/japan/constitution",
    "/constitution/japan",
  ].sort());

  const unknown = harness({
    current: fingerprints(),
    stored: storedAfter(fingerprints()),
  });
  const rejected = await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: parsePageRebuildForce("japan,atlantis"),
    deps: unknown.deps,
  });
  assert.equal(rejected.status, 400);
  assert.deepEqual(unknown.calls.refreshed, []);
});

test("a sitemap without country pages is a failed run", async () => {
  const { deps } = harness({ current: fingerprints(), stored: new Map() });
  const run = await runPageRebuild({
    targets: TARGETS.slice(0, 2),
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps,
  });
  assert.equal(run.status, 500);
  assert.equal(run.body.outcome, "empty_result");
});

test("a slug that disappears has its old pages invalidated and its fingerprint forgotten", async () => {
  // France was rebuilt earlier under the slug "france"; it is now "republic-of-france".
  const before = fingerprints();
  const stored = storedAfter(before);
  const after: CurrentFingerprints = {
    ...before,
    countries: before.countries.map((row) =>
      row.slug === "france" ? { ...row, slug: "republic-of-france" } : row,
    ),
  };
  const { calls, deps } = harness({ current: after, stored });
  await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps,
  });
  for (const path of [
    "/country/france",
    "/country/france/civica-data",
    "/country/france/constitution",
    "/constitution/france",
  ]) {
    assert.ok(calls.invalidated.includes(path), `${path} invalidated`);
  }
  assert.deepEqual(calls.forgotten, [countryPageKey("france")]);
  assert.ok(!calls.invalidated.includes("/country/japan"));
});

test("a run that runs out of time finishes whole countries and marks nothing stale", async () => {
  const { calls, deps } = harness({
    current: fingerprints(),
    stored: new Map(),
    // Reaches the site pages, both profiles, and France's Explorer page.
    skipped: 1,
  });
  const run = await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps,
  });
  assert.equal(run.status, 200);
  assert.equal(run.body.pagesLeftForNextRun, 1);
  assert.deepEqual(calls.invalidated, []);
  assert.deepEqual(calls.refreshed, [
    "/",
    "/rankings",
    SITEMAP_PATH,
    "/country/france",
    "/country/france/civica-data",
    "/country/france/constitution",
    "/country/japan",
    "/country/japan/civica-data",
    "/country/japan/constitution",
    "/constitution/france",
    "/constitution/japan",
  ]);

  // The next night does only what was left.
  const next = harness({
    current: fingerprints(),
    stored: new Map(
      calls.stored.map(({ pageKey, fingerprint }) => [
        pageKey,
        { fingerprint, fingerprintVersion: PAGE_FINGERPRINT_VERSION },
      ]),
    ),
  });
  await runPageRebuild({
    targets: TARGETS,
    origin: ORIGIN,
    dryRun: false,
    force: { kind: "none" },
    deps: next.deps,
  });
  assert.deepEqual(next.calls.refreshed, [
    "/",
    "/rankings",
    SITEMAP_PATH,
    "/constitution/japan",
  ]);
});
