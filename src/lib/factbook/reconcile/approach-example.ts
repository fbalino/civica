/**
 * The figure /methodology/approach follows through the six steps: Argentina's
 * population, with the records of the reconciliation method's frozen worked
 * example 6. `approach-example.test.ts` runs them through the resolver, so the
 * account on the page cannot drift from the rules.
 */
import type { DecisionTraceCode } from "./types";

export const APPROACH_EXAMPLE = {
  factKey: "population_total",
  iso3: "ARG",
  records: [
    { sourceId: "un_data", publisher: "United Nations (World Population Prospects)", value: 45_696_160, year: 2024, printed: "2024", kind: "measured" },
    { sourceId: "world_bank", publisher: "World Bank", value: 45_696_160, year: 2024, printed: "2024", kind: "measured" },
    { sourceId: "cia_factbook", publisher: "CIA World Factbook", value: 45_418_096, year: 2025, printed: "2025 est.", kind: "measured" },
    { sourceId: "wikidata", publisher: "Wikidata", value: 44_938_712, year: 2019, printed: "2019", kind: "measured" },
    { sourceId: "imf_weo", publisher: "IMF", value: 50_394_000, year: 2031, printed: "2031 forecast", kind: "projected" },
  ],
  /** What each step does to these five records. */
  steps: {
    row_eligibility: "All five records hold a value and none has failed a check, so all five are considered.",
    measurement_partition: "The IMF figure is for 2031, so it is a forecast and is set aside. Four measurements remain.",
    source_lineage: "The World Bank takes its population series from the United Nations, so the two identical figures are one piece of evidence.",
    precedence_rule: "Wikidata’s 2019 is the oldest. The Factbook labels its figure “2025 est.”, but for population the CIA builds that estimate from the year before, so we count it as 2024. Among the 2024 records the United Nations goes first, because it produces the figure.",
    guard_result: "The UN figure is within 1% of the Factbook’s, so it passes. The margin for population is a difference of more than half: the check is there to catch errors of unit or definition, not ordinary disagreement.",
    canonical_selection: "The page shows the UN’s 45,696,160 for 2024 and keeps the other four records beside it.",
  } satisfies Record<DecisionTraceCode, string>,
} as const;
