"use client";

import { EVIDENCE_MEASURES } from "@/lib/governance-evidence/measures";
import { unpackValue, type PackedValue } from "@/lib/governance-evidence/packed";
import { EvidenceCurve } from "./EvidenceCurve";

/**
 * Every measure with every country, each of which can be pointed at. The
 * drawings are worked out here from the bare figures, because five worlds of
 * marks weigh many times what their numbers do.
 */
export function WorldCurves({ world, states, year, readAt, listed }: {
  world: Readonly<Record<string, readonly PackedValue[]>>;
  states: number;
  year: number;
  /** When each source was last read, by source id. */
  readAt: Readonly<Record<string, string | null>>;
  /** Sources whose terms allow a list of all their figures. The others lead to the countries instead. */
  listed: readonly string[];
}) {
  return EVIDENCE_MEASURES.map((measure, index) => {
    const [sourceId] = measure.id.split(":");
    return (
      <EvidenceCurve
        key={measure.id}
        opens={index === 0}
        measure={measure}
        world={(world[measure.id] ?? []).map(unpackValue)}
        states={states}
        year={year}
        retrievedAt={readAt[sourceId] ?? null}
        worldHref={listed.includes(sourceId) ? undefined : "#countries"}
      />
    );
  });
}
