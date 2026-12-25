import assert from "node:assert/strict";
import test from "node:test";

import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import { coverageGroups, coverageTotals } from "./coverage-matrix";

const row = (sourceId: string, valueType: "measured" | "projected" = "measured") => ({ sourceId, status: "active", valueType });
const fact = (factKey: string, ...sources: ReturnType<typeof row>[]) =>
  ({ factKey, canonical: sources[0] ?? null, all: sources, decisionReason: "single_source", decisionTrace: [] }) as unknown as ResolverOutput;

const KEYS = ["population_total", "birth_rate", "gdp_nominal_usd_billions", "inflation_rate", "capital"];

test("each subject counts its kinds of fact, the ones held, and the ones that rest on more than one source", () => {
  const groups = coverageGroups(
    KEYS,
    {
      // The World Bank repeats the UN's own estimate: two sources, one producer.
      population_total: fact("population_total", row("world_bank"), row("un_data")),
      gdp_nominal_usd_billions: fact("gdp_nominal_usd_billions", row("imf_weo"), row("world_bank")),
      // A forecast is not a second source for a measurement.
      inflation_rate: fact("inflation_rate", row("world_bank"), row("imf_weo", "projected")),
      // A record that was set aside is not held.
      capital: fact("capital"),
    },
    "URY",
  );
  const read = Object.fromEntries(groups.map(({ id, size, held }) => [id, [size, held.held, held.several, held.independent]]));
  assert.deepEqual(read, { identity: [1, 0, 0, 0], demographics: [2, 1, 1, 0], economy: [2, 2, 1, 1] });
  assert.deepEqual(coverageTotals(groups), { size: 5, held: 3, several: 2, independent: 1 });
});

test("a subject nobody has a fact for is left out, and nothing held is a count of zero", () => {
  assert.deepEqual(coverageGroups(["population_total"], {}, null).map(({ id, held }) => [id, held.held]), [["demographics", 0]]);
});
