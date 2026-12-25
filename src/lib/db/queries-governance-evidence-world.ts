import { and, asc, eq } from "drizzle-orm";

import { GOVERNANCE_EVIDENCE_RELEASE_ID, GOVERNANCE_EVIDENCE_YEAR } from "@/lib/ci/governance-evidence";
import { evidenceValue, type EvidenceValue } from "@/lib/governance-evidence/measures";
import { db } from "./index";
import { readerNameColumn } from "./reader-name";
import { ciResearchPanelRows, jurisdictions } from "./schema";

/**
 * Every sovereign state's figure in the frozen evidence release, by measure
 * ("vdem:v2x_libdem"). The release never changes, so a country page that draws
 * the world behind its own figure stays right between its own rebuilds.
 */
export async function getGovernanceEvidenceWorld(): Promise<Record<string, EvidenceValue[]>> {
  const rows = await db
    .select({
      slug: jurisdictions.slug,
      name: readerNameColumn,
      sourceId: ciResearchPanelRows.sourceId,
      indicatorId: ciResearchPanelRows.indicatorId,
      value: ciResearchPanelRows.value,
      uncertaintyLower: ciResearchPanelRows.uncertaintyLower,
      uncertaintyUpper: ciResearchPanelRows.uncertaintyUpper,
    })
    .from(ciResearchPanelRows)
    .innerJoin(jurisdictions, eq(ciResearchPanelRows.jurisdictionId, jurisdictions.id))
    .where(
      and(
        eq(ciResearchPanelRows.releaseId, GOVERNANCE_EVIDENCE_RELEASE_ID),
        eq(ciResearchPanelRows.periodYear, GOVERNANCE_EVIDENCE_YEAR),
        eq(jurisdictions.type, "sovereign_state"),
      ),
    )
    .orderBy(asc(readerNameColumn));
  const world: Record<string, EvidenceValue[]> = {};
  for (const row of rows) {
    const value = evidenceValue(row, row);
    if (value) (world[`${row.sourceId}:${row.indicatorId}`] ??= []).push(value);
  }
  return world;
}
