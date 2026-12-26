import assert from "node:assert/strict";
import test from "node:test";

import { factSnapshots } from "@/lib/db/schema";
import type { CountryFactHistoryWriter } from "@/lib/factbook/country-fact-history-writer";
import { classifyObservationValueType } from "../etl-runner";
import { syncEurostat } from "../sync-eurostat";
import { syncIloIlostat } from "../sync-ilo-ilostat";
import { syncImfWeo } from "../sync-imf-weo";
import { syncOecdStat } from "../sync-oecd-stat";

// 2027-01-01T00:30:00Z is already 2027 in UTC, while still 2026-12-31 in negative UTC offsets.
const DEC_31_UTC = new Date("2026-12-31T23:30:00Z");
const JAN_01_UTC = new Date("2027-01-01T00:30:00Z");

const J_FIX = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "fixture-country",
  iso3: "FIX",
  iso2: "FX",
};
const J_USA = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "united-states",
  iso3: "USA",
  iso2: "US",
};
const J_FRA = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "france",
  iso3: "FRA",
  iso2: "FR",
};

function createFixtureHarness() {
  const snapshots: Array<Record<string, unknown>> = [];
  const facts: Array<Record<string, unknown>> = [];

  const db = {
    insert(table: unknown) {
      return {
        values(row: Record<string, unknown>) {
          return {
            onConflictDoNothing: async () => {
              if (table === factSnapshots) {
                snapshots.push({ id: `snapshot-${snapshots.length + 1}`, ...row });
              }
            },
          };
        },
      };
    },
    select() {
      return {
        from(table: unknown) {
          return {
            where() {
              return {
                limit: async () =>
                  table === factSnapshots && snapshots.length > 0
                    ? [{ id: snapshots[snapshots.length - 1].id }]
                    : [],
                then(resolve: (value: unknown[]) => unknown) {
                  return Promise.resolve([]).then(resolve);
                },
              };
            },
          };
        },
      };
    },
  } as unknown as typeof import("@/lib/db").db;

  const writeFact: CountryFactHistoryWriter = async (_db, write) => {
    facts.push(structuredClone(write.values as Record<string, unknown>));
  };

  return {
    db,
    facts,
    baseOptions: (clock: Date) => ({
      atlasReleaseId: "atlas-test",
      writeFact,
      now: () => clock,
      persistDisputes: async () => ({
        jurisdictionsScanned: 1,
        pairsScanned: 1,
        proposedTotal: 0,
        inserted: 0,
        skippedDuplicate: 0,
        skippedNoFactGroup: 0,
        errors: [],
      }),
      markSynced: async () => [],
      onProgress: () => {},
    }),
  };
}

test("classifyObservationValueType uses UTC year at the year boundary", () => {
  assert.equal(classifyObservationValueType(2026, DEC_31_UTC), "measured");
  assert.equal(classifyObservationValueType(2027, DEC_31_UTC), "projected");
  assert.equal(classifyObservationValueType(2027, JAN_01_UTC), "measured");
  assert.equal(classifyObservationValueType(2028, JAN_01_UTC), "projected");
  assert.equal(classifyObservationValueType(null, DEC_31_UTC), "measured");
});

test("IMF WEO, ILO ILOSTAT, OECD.Stat, and Eurostat classify projections from UTC year", async () => {
  // IMF WEO
  const imfDec = createFixtureHarness();
  const imfDecSummary = await syncImfWeo(imfDec.db, {
    ...imfDec.baseOptions(DEC_31_UTC),
    factKey: "inflation_rate",
    jurisdictions: [J_FIX],
    fetchCatalog: async () =>
      new Map([
        [
          "PCPIPCH",
          {
            label: "Inflation",
            unit: "Annual percent change",
            source: "World Economic Outlook (April 2026)",
            dataset: "WEO",
          },
        ],
      ]),
    fetchIndicator: async () => ({ FIX: { "2027": 2.5 } }),
  });
  assert.equal(imfDec.facts[0]?.valueType, "projected");
  assert.equal(imfDecSummary.countersByFactKey.inflation_rate?.forecast_rows, 1);

  const imfJan = createFixtureHarness();
  const imfJanSummary = await syncImfWeo(imfJan.db, {
    ...imfJan.baseOptions(JAN_01_UTC),
    factKey: "inflation_rate",
    jurisdictions: [J_FIX],
    fetchCatalog: async () =>
      new Map([
        [
          "PCPIPCH",
          {
            label: "Inflation",
            unit: "Annual percent change",
            source: "World Economic Outlook (April 2026)",
            dataset: "WEO",
          },
        ],
      ]),
    fetchIndicator: async () => ({ FIX: { "2027": 2.5 } }),
  });
  assert.equal(imfJan.facts[0]?.valueType, "measured");
  assert.equal(imfJanSummary.countersByFactKey.inflation_rate?.forecast_rows, 0);

  // ILO ILOSTAT
  const iloDec = createFixtureHarness();
  const iloDecSummary = await syncIloIlostat(iloDec.db, {
    ...iloDec.baseOptions(DEC_31_UTC),
    factKey: "unemployment_rate_pct",
    jurisdictions: [J_FIX],
    fetchToc: async () => new Map(),
    fetchIndicator: async () => [
      {
        refArea: "FIX",
        source: "XA:1",
        indicator: "UNE_2EAP_SEX_AGE_RT_A",
        sex: "SEX_T",
        classif1: "AGE_YTHADULT_YGE15",
        time: 2027,
        obsValue: 5.2,
        obsStatus: null,
      },
    ],
  });
  assert.equal(iloDec.facts[0]?.valueType, "projected");
  assert.equal(iloDecSummary.countersByFactKey.unemployment_rate_pct?.projection_rows, 1);

  const iloJan = createFixtureHarness();
  const iloJanSummary = await syncIloIlostat(iloJan.db, {
    ...iloJan.baseOptions(JAN_01_UTC),
    factKey: "unemployment_rate_pct",
    jurisdictions: [J_FIX],
    fetchToc: async () => new Map(),
    fetchIndicator: async () => [
      {
        refArea: "FIX",
        source: "XA:1",
        indicator: "UNE_2EAP_SEX_AGE_RT_A",
        sex: "SEX_T",
        classif1: "AGE_YTHADULT_YGE15",
        time: 2027,
        obsValue: 5.2,
        obsStatus: null,
      },
    ],
  });
  assert.equal(iloJan.facts[0]?.valueType, "measured");
  assert.equal(iloJanSummary.countersByFactKey.unemployment_rate_pct?.projection_rows, 0);

  // OECD.Stat
  const oecdDec = createFixtureHarness();
  const oecdDecSummary = await syncOecdStat(oecdDec.db, {
    ...oecdDec.baseOptions(DEC_31_UTC),
    factKey: "fiscal_balance_pct_gdp",
    jurisdictions: [J_USA],
    fetchIndicator: async () => ({
      latestByIso3: new Map([["USA", { year: 2027, value: -6.2 }]]),
      observationCount: 1,
      nonMemberCount: 0,
    }),
  });
  assert.equal(oecdDecSummary.countersByFactKey.fiscal_balance_pct_gdp?.forecast_rows, 1);

  const oecdJan = createFixtureHarness();
  const oecdJanSummary = await syncOecdStat(oecdJan.db, {
    ...oecdJan.baseOptions(JAN_01_UTC),
    factKey: "fiscal_balance_pct_gdp",
    jurisdictions: [J_USA],
    fetchIndicator: async () => ({
      latestByIso3: new Map([["USA", { year: 2027, value: -6.2 }]]),
      observationCount: 1,
      nonMemberCount: 0,
    }),
  });
  assert.equal(oecdJanSummary.countersByFactKey.fiscal_balance_pct_gdp?.forecast_rows, 0);

  // Eurostat
  const euroDec = createFixtureHarness();
  const euroDecSummary = await syncEurostat(euroDec.db, {
    ...euroDec.baseOptions(DEC_31_UTC),
    factKey: "inflation_rate",
    jurisdictions: [J_FRA],
    fetchIndicator: async () => ({
      latestByIso2: new Map([["FR", { year: 2027, value: 1.2 }]]),
      observationCount: 1,
      nonMemberCount: 0,
      upstreamUpdated: "2026-12-31",
    }),
  });
  assert.equal(euroDec.facts[0]?.valueType, "projected");
  assert.equal(euroDecSummary.countersByFactKey.inflation_rate?.projection_rows, 1);

  const euroJan = createFixtureHarness();
  const euroJanSummary = await syncEurostat(euroJan.db, {
    ...euroJan.baseOptions(JAN_01_UTC),
    factKey: "inflation_rate",
    jurisdictions: [J_FRA],
    fetchIndicator: async () => ({
      latestByIso2: new Map([["FR", { year: 2027, value: 1.2 }]]),
      observationCount: 1,
      nonMemberCount: 0,
      upstreamUpdated: "2027-01-01",
    }),
  });
  assert.equal(euroJan.facts[0]?.valueType, "measured");
  assert.equal(euroJanSummary.countersByFactKey.inflation_rate?.projection_rows, 0);
});
