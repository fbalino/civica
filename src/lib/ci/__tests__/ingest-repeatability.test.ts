import assert from "node:assert/strict";
import test from "node:test";
import { ciMethodologyVersions, ciSourceIngestions, jurisdictions } from "@/lib/db/schema";
import { runIngestion } from "../ingest";
import type { IngestionResult } from "../types";

const fixture: IngestionResult = { sourceId: "vdem", dimension: "democratic_quality", datasetYear: 2024, globalMinObserved: 0, globalMaxObserved: 1, records: [{ iso3: "CAN", year: 2024, dimension: "democratic_quality", indicator: "v2x_libdem", rawValue: 0.8, nativeMin: 0, nativeMax: 1, isInverted: false }] };

function harness(opts?: { failOnScoreWrite?: boolean }) {
  const ingestions = new Map<string, Record<string, unknown>>();
  const scores = new Map<string, Record<string, unknown>>();
  const statusDuringScoreWrite: string[] = [];
  let writes = 0;
  const db = {
    select: () => ({ from: (table: unknown) => {
      if (table === jurisdictions) return { where: async () => [{ id: "jurisdiction-1", iso3: "CAN" }] };
      if (table === ciMethodologyVersions) return { where: () => ({ limit: async () => [{ id: "beta-r5" }] }) };
      throw new Error("unexpected select");
    } }),
    insert: (table: unknown) => ({ values: (value: Record<string, unknown>) => ({ onConflictDoUpdate: () => {
      if (table !== ciSourceIngestions) {
        const currentHeader = [...ingestions.values()][0];
        statusDuringScoreWrite.push(String(currentHeader?.status ?? ""));
        if (opts?.failOnScoreWrite) {
          return {
            returning: async () => { throw new Error("score write failed mid-loop"); },
            then: (_resolve: unknown, reject: (err: Error) => void) => reject(new Error("score write failed mid-loop")),
          };
        }
      }
      const target = table === ciSourceIngestions ? ingestions : scores;
      const key = table === ciSourceIngestions ? `${value.sourceId}:${value.dimension}:${value.datasetYear}` : `${value.jurisdictionId}:${value.dimension}:${value.quarter}:${value.methodologyVersion}`;
      const row = { id: target.get(key)?.id ?? `row-${target.size + 1}`, ...structuredClone(value) };
      target.set(key, row); writes++;
      return { returning: async () => [{ id: row.id }], then: (resolve: (value: unknown) => void) => resolve(undefined) };
    } }) }),
    update: (table: unknown) => ({
      set: (value: Record<string, unknown>) => ({
        where: async () => {
          if (table === ciSourceIngestions) {
            const first = [...ingestions.values()][0];
            if (first) {
              const { ingestedAt: _ignored, ...plain } = value;
              void _ignored;
              Object.assign(first, structuredClone(plain));
            }
            writes++;
          }
        },
      }),
    }),
  };
  return { db: db as never, ingestions, scores, statusDuringScoreWrite, writes: () => writes };
}

const markSynced = (async () => []) as never;

test("Index fixture applications converge without duplicate ingestion or score rows", async () => {
  const state = harness();
  await runIngestion(state.db, fixture, { markSynced });
  const first = structuredClone({ ingestions: [...state.ingestions], scores: [...state.scores] });
  await runIngestion(state.db, fixture, { markSynced });
  assert.deepEqual({ ingestions: [...state.ingestions], scores: [...state.scores] }, first);
  assert.equal(state.ingestions.size, 1);
  assert.equal(state.scores.size, 1);
});

test("Index dry-run is stable and performs zero writes", async () => {
  const state = harness();
  const first = await runIngestion(state.db, fixture, { dryRun: true, markSynced });
  const second = await runIngestion(state.db, fixture, { dryRun: true, markSynced });
  assert.deepEqual(first, second);
  assert.equal(state.writes(), 0);
});

test("Index empty upstream fails loudly before writes or freshness", async () => {
  const state = harness();
  let freshnessCalls = 0;
  await assert.rejects(runIngestion(state.db, { ...fixture, records: [] }, { markSynced: (async () => { freshnessCalls++; return []; }) as never }), /zero records/);
  assert.equal(state.writes(), 0);
  assert.equal(freshnessCalls, 0);
});

test("Index direct ingestion marks header completed only after all score rows are written", async () => {
  // Mid-loop score failure must NEVER leave status = 'completed'.
  const failing = harness({ failOnScoreWrite: true });
  let freshnessCalls = 0;
  await assert.rejects(
    runIngestion(failing.db, fixture, {
      markSynced: (async () => {
        freshnessCalls++;
        return [];
      }) as never,
    }),
    /score write failed mid-loop/,
  );
  const failedHeader = [...failing.ingestions.values()][0];
  assert.ok(failedHeader, "ingestion header should exist before score writes");
  assert.notEqual(failedHeader.status, "completed");
  assert.equal(freshnessCalls, 0);

  // Clean run: status is not 'completed' while writing scores, then becomes 'completed' after.
  const clean = harness();
  await runIngestion(clean.db, fixture, { markSynced });
  assert.deepEqual(clean.statusDuringScoreWrite, ["in_progress"]);
  const completedHeader = [...clean.ingestions.values()][0];
  assert.equal(completedHeader?.status, "completed");
  assert.equal(completedHeader?.countriesCovered, 1);
});
