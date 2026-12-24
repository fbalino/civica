import assert from "node:assert/strict";
import test from "node:test";

import { summarizeCronReports } from "@/lib/api/cron-output";
import { pulseV2IngestCronOutcome } from "@/lib/pulse/v2/cron-outcomes";
import type { IngestSummary } from "@/lib/pulse/v2/ingest";
import vercelConfig from "../../../vercel.json";

import {
  expectedPipelineSlotsPastGrace,
  finishPipelineRun,
  pipelineAlerts,
  sourceVersionsForPipeline,
  startPipelineRun,
  summarizePipelinePayload,
  type PipelineRunStore,
} from "./pipeline-observability";

const starts: Parameters<PipelineRunStore["start"]>[0][] = [];

const memoryStore: PipelineRunStore = {
  async start(input) {
    starts.push(input);
    return { id: input.id, startedAt: input.startedAt };
  },
  async finish() {
    // Start-contract coverage is sufficient for this pure unit fixture.
  },
  async advancedSources() {
    return [];
  },
};

test("registered pipelines derive bounded declared source versions", async () => {
  const versions = sourceVersionsForPipeline("factbook.wdi");
  assert.deepEqual(versions.map((entry) => entry.sourceId), ["world_bank"]);
  const handle = await startPipelineRun(
    {
      pipelineId: "factbook.wdi",
      triggerKind: "scheduled",
      executionKey: "a".repeat(64),
      scheduleSlot: new Date("2026-07-15T08:00:00.000Z"),
      startedAt: new Date("2026-07-15T08:01:00.000Z"),
    },
    memoryStore,
  );
  assert.equal(handle.pipelineId, "factbook.wdi");
  const sourceVersion = starts.at(-1)?.sourceVersions[0];
  assert.equal(sourceVersion !== undefined && sourceVersion.upstreamVersion.length > 0, true);
});

test("a retry retains the store-owned logical run identity", async () => {
  const firstStartedAt = new Date("2026-07-15T08:01:00.000Z");
  const handle = await startPipelineRun(
    {
      pipelineId: "factbook.wdi",
      triggerKind: "scheduled",
      executionKey: "b".repeat(64),
      scheduleSlot: new Date("2026-07-15T08:00:00.000Z"),
      startedAt: new Date("2026-07-15T08:04:00.000Z"),
    },
    {
      async start() {
        return { id: "retained-logical-run", startedAt: firstStartedAt };
      },
      async finish() {},
      async advancedSources() {
        return [];
      },
    },
  );
  assert.equal(handle.id, "retained-logical-run");
  assert.equal(handle.startedAt, firstStartedAt);
});

test("payload counters never coerce unknown values into zero", () => {
  assert.deepEqual(
    summarizePipelinePayload({
      jurisdictionsInScope: 190,
      totalWritten: 188,
      errorCount: 2,
    }),
    { rowsRead: 190, rowsWritten: 188, rowsRejected: 2, costMicrousd: null },
  );
  assert.deepEqual(summarizePipelinePayload({ ok: true }), {
    rowsRead: null,
    rowsWritten: null,
    rowsRejected: null,
    costMicrousd: null,
  });
});

test("a run-level total outranks a nested per-item counter", () => {
  // factbook.sync-classifications reports per-publisher errors before the
  // run total; the first nested match would record 0 of 3 errors.
  assert.deepEqual(
    summarizePipelinePayload({
      worldBank: { regionRows: 217, errors: 0 },
      vdem: { rows: 179, errors: 3 },
      monarchy: { monarchyRows: 43, errors: 0 },
      totalErrors: 3,
    }).rowsRejected,
    3,
  );
  // Equal depth keeps key order, so earlier routes keep their picks.
  assert.equal(
    summarizePipelinePayload({
      summary: { candidates: 40, collisionCandidates: 2 },
    }).rowsRead,
    40,
  );
});

test("missed, failed, empty, and anomalous rows become closed alerts", () => {
  const alerts = pipelineAlerts({
    now: new Date("2026-07-16T12:00:00.000Z"),
    expectedSlots: new Map([
      ["factbook.wdi", new Date("2026-07-16T08:00:00.000Z")],
      ["pulse.v2.ingest", new Date("2026-07-16T08:00:00.000Z")],
    ]),
    rows: [
      {
        pipelineId: "pulse.v2.ingest",
        triggerKind: "scheduled",
        scheduleSlot: new Date("2026-07-16T08:00:00.000Z"),
        status: "failed",
        startedAt: new Date("2026-07-16T08:00:00.000Z"),
        completedAt: new Date("2026-07-16T08:02:00.000Z"),
        rowsRead: 100,
        rowsWritten: 0,
        rowsRejected: 0,
      },
      {
        pipelineId: "atlas.constitutions",
        triggerKind: "manual",
        scheduleSlot: null,
        status: "empty",
        startedAt: new Date("2026-07-16T08:00:00.000Z"),
        completedAt: new Date("2026-07-16T08:02:00.000Z"),
        rowsRead: 0,
        rowsWritten: 0,
        rowsRejected: 0,
      },
      {
        pipelineId: "atlas.elections",
        triggerKind: "manual",
        scheduleSlot: null,
        status: "anomalous",
        startedAt: new Date("2026-07-16T08:00:00.000Z"),
        completedAt: new Date("2026-07-16T08:02:00.000Z"),
        rowsRead: 100,
        rowsWritten: 75,
        rowsRejected: 25,
      },
    ],
  });
  assert.deepEqual(
    alerts.map(({ id, pipelineId }) => `${id}:${pipelineId}`),
    [
      "empty:atlas.constitutions",
      "anomalous:atlas.elections",
      "missed:factbook.wdi",
      "failed:pulse.v2.ingest",
    ],
  );
});

test("a newer successful row clears a prior failed alert for the same pipeline", () => {
  const latestRows = [
    {
      pipelineId: "factbook.wdi",
      triggerKind: "scheduled" as const,
      scheduleSlot: new Date("2026-07-15T08:00:00.000Z"),
      status: "failed" as const,
      startedAt: new Date("2026-07-15T08:01:00.000Z"),
      completedAt: new Date("2026-07-15T08:02:00.000Z"),
      rowsRead: 100,
      rowsWritten: 0,
      rowsRejected: 0,
    },
    {
      pipelineId: "factbook.wdi",
      triggerKind: "scheduled" as const,
      scheduleSlot: new Date("2026-07-16T08:00:00.000Z"),
      status: "succeeded" as const,
      startedAt: new Date("2026-07-16T08:01:00.000Z"),
      completedAt: new Date("2026-07-16T08:02:00.000Z"),
      rowsRead: 100,
      rowsWritten: 100,
      rowsRejected: 0,
    },
  ];
  assert.deepEqual(
    pipelineAlerts({
      now: new Date("2026-07-16T12:00:00.000Z"),
      expectedSlots: new Map([
        ["factbook.wdi", new Date("2026-07-16T08:00:00.000Z")],
      ]),
      rows: latestRows,
    }),
    [],
  );
});

test("the pipeline monitor cannot create a recursive alert about itself", () => {
  const monitorId = "operations.pipeline-alerts";
  const alerts = pipelineAlerts({
    now: new Date("2026-07-16T12:00:00.000Z"),
    expectedSlots: new Map([
      [monitorId, new Date("2026-07-16T08:00:00.000Z")],
      ["factbook.wdi", new Date("2026-07-16T08:00:00.000Z")],
    ]),
    rows: [
      {
        pipelineId: monitorId,
        triggerKind: "scheduled",
        scheduleSlot: new Date("2026-07-16T08:00:00.000Z"),
        status: "failed",
        startedAt: new Date("2026-07-16T08:00:00.000Z"),
        completedAt: new Date("2026-07-16T08:01:00.000Z"),
        rowsRead: null,
        rowsWritten: null,
        rowsRejected: null,
      },
    ],
    ignoredPipelineIds: new Set([monitorId]),
  });

  assert.deepEqual(
    alerts.map(({ id, pipelineId }) => `${id}:${pipelineId}`),
    ["missed:factbook.wdi"],
  );
});

/** The payload shape `/api/cron/pulse/v2/ingest` returns for a partial run. */
function partialPulseIngestPayload() {
  const summary: IngestSummary = {
    runId: "pulse-run",
    versionKey: "pulse-version",
    reports: [
      { source: "acled", fetched: 0, inserted: 0, skippedDuplicate: 0, unmatchedCountry: 0, wouldWrite: 0, error: "access gated" },
      { source: "civicus", fetched: 10, inserted: 0, skippedDuplicate: 10, unmatchedCountry: 1, wouldWrite: 10 },
      { source: "gdelt", fetched: 0, inserted: 0, skippedDuplicate: 0, unmatchedCountry: 0, wouldWrite: 0, error: "connect timeout" },
      { source: "hrw", fetched: 20, inserted: 2, skippedDuplicate: 18, unmatchedCountry: 2, wouldWrite: 20 },
      { source: "ipu", fetched: 6, inserted: 2, skippedDuplicate: 4, unmatchedCountry: 0, wouldWrite: 6 },
    ],
    totalFetched: 36,
    totalInserted: 4,
    totalSkipped: 32,
    totalUnmatched: 3,
    totalWouldWrite: 36,
    sourcesStamped: ["hrw", "ipu_parline"],
    dryRun: false,
    reused: false,
  };
  const outcome = pulseV2IngestCronOutcome(summary);
  return {
    ok: outcome.ok,
    outcome: outcome.outcome,
    failedConnectors: outcome.failedConnectors,
    step: "pulse.v2.ingest",
    dryRun: false,
    started: "2026-09-25T08:00:15.459Z",
    finished: "2026-09-25T08:01:11.536Z",
    summary: { ...summary, reports: summarizeCronReports(summary.reports) },
  };
}

function recordingStore(advanced: readonly string[]) {
  const finishes: Parameters<PipelineRunStore["finish"]>[0][] = [];
  const lookups: string[][] = [];
  const store: PipelineRunStore = {
    async start(input) {
      return { id: input.id, startedAt: input.startedAt };
    },
    async finish(input) {
      finishes.push(input);
    },
    async advancedSources({ sourceIds }) {
      lookups.push([...sourceIds]);
      return sourceIds.filter((id) => advanced.includes(id));
    },
  };
  return { store, finishes, lookups };
}

const PULSE_RUN = {
  id: "run-1",
  pipelineId: "pulse.v2.ingest",
  triggerKind: "scheduled" as const,
  startedAt: new Date("2026-09-25T08:00:15.459Z"),
  completedAt: new Date("2026-09-25T08:01:11.536Z"),
};

test("a partial Pulse ingest records its run totals and the sources its writer stamped", async () => {
  // The database shows both stamped sources, plus an unrelated stamp that
  // this failed run did not report and must not claim.
  const { store, finishes, lookups } = recordingStore(["hrw", "ipu_parline", "amnesty"]);
  const payload = partialPulseIngestPayload();
  const status = await finishPipelineRun(
    { ...PULSE_RUN, responseStatus: 502, succeeded: false, payload },
    store,
  );
  assert.equal(status, "failed");
  assert.deepEqual(finishes[0].metrics, {
    rowsRead: 36,
    rowsWritten: 4,
    rowsRejected: 3,
    costMicrousd: null,
  });
  assert.deepEqual(finishes[0].freshnessSourceIds, ["hrw", "ipu_parline"]);
  assert.deepEqual(lookups, [["hrw", "ipu_parline"]]);
  assert.equal(finishes[0].errorSummary, "partial");
});

test("a failed run records only reported stamps the database confirms", async () => {
  const unreported = recordingStore(["hrw"]);
  await finishPipelineRun(
    {
      ...PULSE_RUN,
      responseStatus: 502,
      succeeded: false,
      payload: { ok: false, outcome: "upstream_timeout" },
    },
    unreported.store,
  );
  assert.deepEqual(unreported.finishes[0].freshnessSourceIds, []);
  assert.deepEqual(unreported.lookups, []);

  const unconfirmed = recordingStore(["hrw"]);
  await finishPipelineRun(
    {
      ...PULSE_RUN,
      responseStatus: 502,
      succeeded: false,
      payload: partialPulseIngestPayload(),
    },
    unconfirmed.store,
  );
  assert.deepEqual(unconfirmed.finishes[0].freshnessSourceIds, ["hrw"]);
});

test("a successful run checks registered and reported sources together", async () => {
  const { store, finishes, lookups } = recordingStore(["gdelt", "ipu_parline"]);
  const payload = partialPulseIngestPayload();
  const status = await finishPipelineRun(
    {
      ...PULSE_RUN,
      responseStatus: 200,
      succeeded: true,
      payload: { ...payload, ok: true, outcome: "completed", failedConnectors: [] },
    },
    store,
  );
  assert.equal(status, "succeeded");
  assert.deepEqual(lookups, [
    ["amnesty", "civicus_monitor", "gdelt", "hrw", "ipu_parline"],
  ]);
  assert.deepEqual(finishes[0].freshnessSourceIds, ["gdelt", "ipu_parline"]);
  assert.equal(finishes[0].errorSummary, null);
});

test("a daily monitor checks jobs that ran shortly before it on their last graced slot", () => {
  // The 10:30 UTC monitor runs 75 minutes after the 09:15 review-SLA job and
  // 30 minutes after the 10:00 page refresh, both inside the 2-hour grace.
  const now = new Date("2026-09-30T10:30:00.000Z");
  const slots = expectedPipelineSlotsPastGrace(
    [
      { id: "pulse.v2.review-sla", schedule: "15 9 * * *" },
      { id: "operations.refresh-pages", schedule: "0 10 * * *" },
      { id: "factbook.refresh-cache", schedule: "30 6 * * *" },
    ],
    now,
  );
  assert.equal(slots.get("pulse.v2.review-sla")?.toISOString(), "2026-09-29T09:15:00.000Z");
  assert.equal(slots.get("operations.refresh-pages")?.toISOString(), "2026-09-29T10:00:00.000Z");
  assert.equal(slots.get("factbook.refresh-cache")?.toISOString(), "2026-09-30T06:30:00.000Z");

  // Yesterday's refresh left no run record: it is reported as missed rather
  // than skipped for being inside today's grace period.
  const alerts = pipelineAlerts({ now, expectedSlots: slots, rows: [] });
  assert.deepEqual(
    alerts.filter(({ id }) => id === "missed").map(({ pipelineId }) => pipelineId).sort(),
    ["factbook.refresh-cache", "operations.refresh-pages", "pulse.v2.review-sla"],
  );
});

test("daily operations run in dependency order inside the 08:00–10:30 UTC window", () => {
  const schedule = new Map(
    (vercelConfig.crons as Array<{ path: string; schedule: string }>).map(
      ({ path, schedule }) => [path, schedule],
    ),
  );
  const minuteOf = (path: string) => {
    const [minute, hour, ...rest] = schedule.get(path)!.split(" ");
    assert.deepEqual(rest, ["*", "*", "*"], `${path} must run daily`);
    return Number(hour) * 60 + Number(minute);
  };
  const order = [
    "/api/cron/pulse/v2/score",
    "/api/cron/pulse/v2/review-sla",
    "/api/cron/operations/health-alerts",
    "/api/cron/operations/error-alerts",
    "/api/cron/operations/pipeline-alerts",
  ].map(minuteOf);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(order.every((minute) => minute >= 8 * 60 && minute <= 10 * 60 + 30));
});

test("changed pages are rebuilt nightly at 04:00 Uruguay time, after the imports (APR-D179)", () => {
  const crons = vercelConfig.crons as Array<{ path: string; schedule: string }>;
  const refresh = crons.find(
    ({ path }) => path === "/api/cron/operations/refresh-pages",
  );
  assert.equal(refresh?.schedule, "0 7 * * *");
  // Every daily data import finishes its slot before the 07:00 UTC rebuild.
  for (const { path, schedule } of crons) {
    const [minute, hour, dayOfMonth, month, dayOfWeek] = schedule.split(" ");
    const daily = dayOfMonth === "*" && month === "*" && dayOfWeek === "*";
    if (!daily || !/^\/api\/cron\/(bills|factbook)\//.test(path)) continue;
    assert.ok(
      Number(hour) * 60 + Number(minute) < 7 * 60,
      `${path} must run before the 07:00 UTC page rebuild`,
    );
  }
});

test("newer manual success clears prior scheduled failure without falsely marking the scheduled slot missed", () => {
  const slot = new Date("2026-10-01T06:00:00.000Z");
  const alerts = pipelineAlerts({
    now: new Date("2026-12-13T10:30:00.000Z"),
    expectedSlots: new Map([["factbook.wikidata", slot]]),
    rows: [
      {
        pipelineId: "factbook.wikidata",
        triggerKind: "scheduled",
        scheduleSlot: slot,
        status: "failed",
        startedAt: new Date("2026-10-01T06:00:31.000Z"),
        completedAt: new Date("2026-10-01T14:27:27.000Z"),
        rowsRead: null,
        rowsWritten: null,
        rowsRejected: null,
      },
      {
        pipelineId: "factbook.wikidata",
        triggerKind: "manual",
        scheduleSlot: null,
        status: "succeeded",
        startedAt: new Date("2026-10-01T15:34:17.000Z"),
        completedAt: new Date("2026-10-01T15:39:24.000Z"),
        rowsRead: 197,
        rowsWritten: 1270,
        rowsRejected: null,
      },
    ],
  });
  assert.deepEqual(alerts, []);
});

test("ignoring intentionally locked pulse.v2.classify suppresses false alerts while preserving real failures", () => {
  const slot = new Date("2026-12-13T08:00:00.000Z");
  const alerts = pipelineAlerts({
    now: new Date("2026-12-13T10:30:00.000Z"),
    expectedSlots: new Map([
      ["pulse.v2.classify", slot],
      ["factbook.us-census", slot],
    ]),
    rows: [
      {
        pipelineId: "pulse.v2.classify",
        triggerKind: "scheduled",
        scheduleSlot: slot,
        status: "failed",
        startedAt: new Date("2026-12-13T08:40:00.000Z"),
        completedAt: new Date("2026-12-13T08:40:01.000Z"),
        rowsRead: null,
        rowsWritten: null,
        rowsRejected: null,
      },
      {
        pipelineId: "factbook.us-census",
        triggerKind: "scheduled",
        scheduleSlot: slot,
        status: "failed",
        startedAt: new Date("2026-12-13T08:01:00.000Z"),
        completedAt: new Date("2026-12-13T08:01:02.000Z"),
        rowsRead: null,
        rowsWritten: null,
        rowsRejected: null,
      },
    ],
    ignoredPipelineIds: new Set(["operations.pipeline-alerts", "pulse.v2.classify"]),
  });
  assert.deepEqual(
    alerts.map(({ id, pipelineId }) => `${id}:${pipelineId}`),
    ["failed:factbook.us-census"],
  );
});
