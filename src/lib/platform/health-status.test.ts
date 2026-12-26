import assert from "node:assert/strict";
import test from "node:test";

import {
  checkHealthStatus,
  createCoalescedHealthChecker,
  healthHttpStatus,
  statusPageDecision,
  type HealthStatusDependencies,
} from "./health-status";

const now = new Date("2026-07-16T12:00:00.000Z");

function healthyDependencies(
  overrides: HealthStatusDependencies = {},
): HealthStatusDependencies {
  return {
    now: () => now,
    env: {
      ANTHROPIC_API_KEY_CHAT: "test-chat-key",
      ANTHROPIC_API_KEY_PULSE_CLASSIFIER: "test-pulse-key",
      DEEPSEEK_API_KEY: "test-key-deepseek",
      GLM_API_KEY: "test-glm-key",
    },
    checkDatabase: async () => undefined,
    probeCriticalAsset: async () => undefined,
    loadPipelineRows: async () => [],
    expectedPipelineSlots: () => new Map(),
    ...overrides,
  };
}

test("health report distinguishes every required component without leaking env values", async () => {
  const report = await checkHealthStatus(
    healthyDependencies({
      env: {
        ANTHROPIC_API_KEY_CHAT: "private-chat-key",
        ANTHROPIC_API_KEY_PULSE_CLASSIFIER: "private-pulse-key",
        DEEPSEEK_API_KEY: "test-key-private-deepseek",
        GLM_API_KEY: "private-glm-key",
      },
    }),
  );

  assert.equal(report.overall, "operational");
  assert.deepEqual(
    report.components.map(({ id, state, optional }) => ({ id, state, optional })),
    [
      { id: "application", state: "operational", optional: false },
      { id: "database", state: "operational", optional: false },
      { id: "critical_assets", state: "operational", optional: false },
      { id: "scheduled_data_freshness", state: "operational", optional: false },
      {
        id: "model_dependent_optional_services",
        state: "operational",
        optional: true,
      },
    ],
  );
  assert.equal(healthHttpStatus(report), 200);
  assert.equal(JSON.stringify(report).includes("private-chat-key"), false);
  assert.equal(JSON.stringify(report).includes("private-pulse-key"), false);
});

test("database failure is an immediate public-status incident and a failing HTTP health check", async () => {
  const report = await checkHealthStatus(
    healthyDependencies({
      checkDatabase: async () => {
        throw new Error("database connection string must not leak");
      },
    }),
  );

  assert.equal(report.overall, "unavailable");
  assert.equal(healthHttpStatus(report), 503);
  assert.deepEqual(statusPageDecision(report), {
    action: "publish",
    incidentStatus: "investigating",
    threshold: "immediate_core_failure",
    components: ["website", "atlas_data"],
  });
  assert.equal(JSON.stringify(report).includes("connection string"), false);
});

test("missed scheduled data becomes a persistence-gated atlas-data incident", async () => {
  const expectedSlot = new Date("2026-07-16T08:00:00.000Z");
  const report = await checkHealthStatus(
    healthyDependencies({
      expectedPipelineSlots: () => new Map([["factbook.wikidata", expectedSlot]]),
    }),
  );

  assert.equal(report.overall, "degraded");
  assert.equal(healthHttpStatus(report), 200);
  assert.deepEqual(statusPageDecision(report), {
    action: "observe",
    incidentStatus: null,
    threshold: "not_met",
    components: ["atlas_data"],
  });
  assert.deepEqual(statusPageDecision(report, 2), {
    action: "publish",
    incidentStatus: "investigating",
    threshold: "two_consecutive_observations",
    components: ["atlas_data"],
  });
});

test("critical assets and Ask Civica are separately represented as non-core incidents", async () => {
  const assetReport = await checkHealthStatus(
    healthyDependencies({
      probeCriticalAsset: async () => {
        throw new Error("asset origin timeout");
      },
    }),
  );
  assert.equal(assetReport.overall, "degraded");
  assert.deepEqual(statusPageDecision(assetReport, 2).components, ["atlas_map"]);

  const modelReport = await checkHealthStatus(
    healthyDependencies({
      env: {
        ANTHROPIC_API_KEY_PULSE_CLASSIFIER: "configured",
        DEEPSEEK_API_KEY: "configured",
        GLM_API_KEY: "configured",
      },
    }),
  );
  assert.equal(modelReport.overall, "operational");
  assert.deepEqual(statusPageDecision(modelReport), {
    action: "observe",
    incidentStatus: null,
    threshold: "not_met",
    components: ["ask_civica"],
  });
  assert.deepEqual(statusPageDecision(modelReport, 2).components, ["ask_civica"]);
});

test("status-page decisions reject an invalid persistence count", async () => {
  const report = await checkHealthStatus(healthyDependencies());
  assert.throws(() => statusPageDecision(report, 0), /positive integer/);
});

test("manual-only pulse.v2.cluster and pulse.v2.classify failures do not degrade health while scheduled job failures still alert", async () => {
  const now = new Date("2026-07-16T12:00:00.000Z");
  const slot = new Date("2026-07-16T08:00:00.000Z");
  const manualOnlyRows = [
    {
      pipelineId: "pulse.v2.cluster",
      triggerKind: "manual" as const,
      scheduleSlot: null,
      status: "failed" as const,
      startedAt: new Date("2026-07-16T08:20:00.000Z"),
      completedAt: new Date("2026-07-16T08:20:05.000Z"),
      rowsRead: 10,
      rowsWritten: 0,
      rowsRejected: 0,
    },
    {
      pipelineId: "pulse.v2.classify",
      triggerKind: "manual" as const,
      scheduleSlot: null,
      status: "failed" as const,
      startedAt: new Date("2026-07-16T08:40:00.000Z"),
      completedAt: new Date("2026-07-16T08:40:05.000Z"),
      rowsRead: 0,
      rowsWritten: 0,
      rowsRejected: 0,
    },
    {
      pipelineId: "pulse.v2.ingest",
      triggerKind: "scheduled" as const,
      scheduleSlot: slot,
      status: "succeeded" as const,
      startedAt: new Date("2026-07-16T08:00:01.000Z"),
      completedAt: new Date("2026-07-16T08:00:30.000Z"),
      rowsRead: 50,
      rowsWritten: 50,
      rowsRejected: 0,
    },
  ];

  const healthy = await checkHealthStatus(
    healthyDependencies({
      now: () => now,
      expectedPipelineSlots: () => new Map([["pulse.v2.ingest", slot]]),
      loadPipelineRows: async () => manualOnlyRows,
    }),
  );
  assert.equal(healthy.overall, "operational");
  assert.equal(
    healthy.components.find((c) => c.id === "scheduled_data_freshness")?.state,
    "operational",
  );

  const degraded = await checkHealthStatus(
    healthyDependencies({
      now: () => now,
      expectedPipelineSlots: () => new Map([["pulse.v2.ingest", slot]]),
      loadPipelineRows: async () => [
        ...manualOnlyRows.slice(0, 2),
        {
          pipelineId: "pulse.v2.ingest",
          triggerKind: "scheduled" as const,
          scheduleSlot: slot,
          status: "failed" as const,
          startedAt: new Date("2026-07-16T08:00:01.000Z"),
          completedAt: new Date("2026-07-16T08:00:30.000Z"),
          rowsRead: 0,
          rowsWritten: 0,
          rowsRejected: 0,
        },
      ],
    }),
  );
  assert.equal(degraded.overall, "degraded");
  assert.equal(
    degraded.components.find((c) => c.id === "scheduled_data_freshness")?.state,
    "degraded",
  );
  assert.deepEqual(statusPageDecision(degraded, 2).components, ["atlas_data"]);
});

test("coalesced public health checker shares in-flight and short-TTL results but surfaces outages promptly", async () => {
  let clock = 1_000;
  let calls = 0;
  let dbUp = true;
  const checker = createCoalescedHealthChecker({
    healthyTtlMs: 15_000,
    unhealthyTtlMs: 5_000,
    now: () => clock,
  });
  const probe = () => {
    calls++;
    return checkHealthStatus(
      healthyDependencies({
        checkDatabase: dbUp
          ? async () => {}
          : async () => {
              throw new Error("db down");
            },
      }),
    );
  };

  // Concurrent requests share one in-flight probe.
  const [a, b] = await Promise.all([checker.check(probe), checker.check(probe)]);
  assert.equal(calls, 1);
  assert.equal(a.overall, "operational");
  assert.equal(b.overall, "operational");

  // Repeat request inside TTL reuses cached result.
  clock += 10_000;
  const cached = await checker.check(probe);
  assert.equal(calls, 1);
  assert.equal(cached.overall, "operational");

  // After TTL expires, a real outage is observed immediately.
  dbUp = false;
  clock += 6_000;
  const outage = await checker.check(probe);
  assert.equal(calls, 2);
  assert.equal(outage.overall, "unavailable");
  assert.equal(healthHttpStatus(outage), 503);

  // Recovery is observed after the shorter unhealthy TTL.
  dbUp = true;
  clock += 6_000;
  const recovered = await checker.check(probe);
  assert.equal(calls, 3);
  assert.equal(recovered.overall, "operational");
});
