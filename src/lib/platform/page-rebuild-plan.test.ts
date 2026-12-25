import assert from "node:assert/strict";
import test from "node:test";

import {
  PAGE_FINGERPRINT_VERSION,
  SITE_PAGE_KEY,
  allCountryPagePaths,
  countryPageKey,
  fingerprintsToStore,
  isCountryPagePath,
  planPageRebuild,
  type CurrentFingerprints,
  type PageRebuildForce,
  type PageRebuildPlan,
  type StoredFingerprint,
} from "./page-rebuild-plan";

const JAPAN = "00000000-0000-4000-8000-000000000001";
const FRANCE = "00000000-0000-4000-8000-000000000002";
const PUBLISHED = new Set(["japan", "france"].flatMap(allCountryPagePaths));

function current(
  change: {
    sharedProfile?: string;
    sharedConstitution?: string;
    franceProfile?: string;
    franceConstitution?: string;
  } = {},
): CurrentFingerprints {
  return {
    shared: {
      profile: change.sharedProfile ?? "g1",
      constitution: change.sharedConstitution ?? "i1",
    },
    countries: [
      { jurisdictionId: JAPAN, slug: "japan", profile: "j1", constitution: "jc1" },
      {
        jurisdictionId: FRANCE,
        slug: "france",
        profile: change.franceProfile ?? "f1",
        constitution: change.franceConstitution ?? "fc1",
      },
    ],
  };
}

/** Stored rows after a run in which only `unrefreshed` was not rebuilt. */
function store(
  plan: PageRebuildPlan,
  before: ReadonlyMap<string, StoredFingerprint> = new Map(),
  unrefreshed: readonly string[] = [],
): Map<string, StoredFingerprint> {
  const after = new Map(before);
  for (const { pageKey, fingerprint } of fingerprintsToStore(
    plan,
    new Set(unrefreshed),
  )) {
    after.set(pageKey, { fingerprint, fingerprintVersion: PAGE_FINGERPRINT_VERSION });
  }
  return after;
}

const REBUILT = store(planPageRebuild(current(), new Map(), PUBLISHED));

function rebuilds(
  state: CurrentFingerprints,
  stored: ReadonlyMap<string, StoredFingerprint> = REBUILT,
  force?: PageRebuildForce,
): string[] {
  return planPageRebuild(state, stored, PUBLISHED, force).groups.map(
    ({ slug, group, reason }) => `${slug} ${group} ${reason}`,
  );
}

test("unchanged content rebuilds no country but still rebuilds the non-country pages", () => {
  assert.deepEqual(rebuilds(current()), []);
  assert.deepEqual(planPageRebuild(current(), REBUILT, PUBLISHED).site, {
    pageKey: SITE_PAGE_KEY,
    reason: "nightly",
  });
});

test("a new bill rebuilds that country's profile but not its Explorer page", () => {
  const plan = planPageRebuild(current({ franceProfile: "f2" }), REBUILT, PUBLISHED);
  assert.deepEqual(
    plan.groups.map(({ paths }) => paths),
    [
      [
        "/country/france",
        "/country/france/civica-data",
        "/country/france/constitution",
        "/governance-evidence/france",
      ],
    ],
  );
});

test("a shared change rebuilds only the kind of page that reads it", () => {
  assert.deepEqual(rebuilds(current({ sharedProfile: "g2" })), [
    "france profile changed",
    "japan profile changed",
  ]);
  assert.deepEqual(rebuilds(current({ sharedConstitution: "i2" })), [
    "france constitution changed",
    "japan constitution changed",
  ]);
});

test("the first run and a new dependency map rebuild everything", () => {
  const everything = [
    "france profile new",
    "japan profile new",
    "france constitution new",
    "japan constitution new",
  ];
  assert.deepEqual(rebuilds(current(), new Map()), everything);
  const oldVersion = new Map(
    [...REBUILT].map(([key, row]) => [
      key,
      { ...row, fingerprintVersion: "page-fingerprint/v0" },
    ]),
  );
  assert.deepEqual(rebuilds(current(), oldVersion), everything);
});

test("forcing one country rebuilds it even when unchanged; unknown slugs are reported", () => {
  const force = { kind: "countries", slugs: ["japan", "atlantis"] } as const;
  assert.deepEqual(rebuilds(current(), REBUILT, force), [
    "japan profile forced",
    "japan constitution forced",
  ]);
  // Another country's pending change is left for the nightly run.
  assert.deepEqual(rebuilds(current({ franceProfile: "f2" }), REBUILT, force), [
    "japan profile forced",
    "japan constitution forced",
  ]);
  const plan = planPageRebuild(current(), REBUILT, PUBLISHED, force);
  assert.equal(plan.site, null);
  assert.deepEqual(plan.unknownSlugs, ["atlantis"]);
});

test("forcing all rebuilds every group", () => {
  const plan = planPageRebuild(current(), REBUILT, PUBLISHED, { kind: "all" });
  assert.equal(plan.groups.length, 4);
  assert.equal(plan.site?.reason, "forced");
});

test("only the group that was not rebuilt is retried on the next run", () => {
  const changed = current({ franceProfile: "f2", franceConstitution: "fc2" });
  const plan = planPageRebuild(changed, REBUILT, PUBLISHED);

  const explorerFailed = store(plan, REBUILT, ["/constitution/france"]);
  assert.deepEqual(rebuilds(changed, explorerFailed), ["france constitution changed"]);

  const profileFailed = store(plan, REBUILT, ["/country/france/civica-data"]);
  assert.deepEqual(rebuilds(changed, profileFailed), ["france profile changed"]);

  assert.deepEqual(rebuilds(changed, store(plan, REBUILT)), []);
});

test("a run that rebuilt nothing stores nothing", () => {
  const plan = planPageRebuild(current({ franceProfile: "f2" }), REBUILT, PUBLISHED);
  const every = new Set(plan.groups.flatMap(({ paths }) => paths));
  assert.deepEqual(fingerprintsToStore(plan, every), []);
});

test("stored values satisfy the table's 64-character hexadecimal CHECK", () => {
  const partial = store(planPageRebuild(current(), new Map(), PUBLISHED), new Map(), [
    "/constitution/france",
  ]);
  for (const { fingerprint } of [...REBUILT.values(), ...partial.values()]) {
    assert.match(fingerprint, /^[a-f0-9]{64}$/);
  }
  assert.ok(partial.has(countryPageKey("france")));
});

test("a page the sitemap does not list is not requested", () => {
  const published = new Set(PUBLISHED);
  published.delete("/constitution/france");
  published.delete("/governance-evidence/france");
  const plan = planPageRebuild(current(), new Map(), published);
  const paths = plan.groups.flatMap((group) => group.paths);
  assert.ok(!paths.includes("/constitution/france"));
  assert.ok(!paths.includes("/governance-evidence/france"));
  assert.ok(paths.includes("/constitution/japan"));
});

test("an Explorer page whose constitution was removed is rebuilt once", () => {
  const published = new Set(PUBLISHED);
  published.delete("/constitution/france");
  const removed = current({ franceConstitution: "" });
  const plan = planPageRebuild(removed, REBUILT, published);
  assert.deepEqual(plan.groups.map(({ paths }) => paths), [["/constitution/france"]]);
  assert.deepEqual(
    planPageRebuild(removed, store(plan, REBUILT), published).groups,
    [],
  );
});

test("country page paths are recognized; other pages under the same roots are not", () => {
  for (const path of allCountryPagePaths("japan")) {
    assert.equal(isCountryPagePath(path), true, path);
  }
  for (const path of [
    "/country",
    "/country/methodology/reconciliation",
    "/governance-evidence",
    "/constitution",
    "/constitution/search",
  ]) {
    assert.equal(isCountryPagePath(path), false, path);
  }
});
