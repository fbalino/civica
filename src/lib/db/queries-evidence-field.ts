import { and, asc, eq, isNotNull } from "drizzle-orm";
import { GOVERNANCE_EVIDENCE_RELEASE_ID, GOVERNANCE_EVIDENCE_YEAR } from "@/lib/ci/governance-evidence";
import { db } from "./index";
import { readerNameColumn } from "./reader-name";
import { ciResearchPanelRows, jurisdictions } from "./schema";

export interface EvidenceFieldRow {
  sourceId: string;
  indicatorId: string;
  slug: string;
  name: string;
  value: number;
}

/**
 * Every sovereign state's value in the release a country's evidence is read
 * from. The release never changes, so a country's cached page that shows its
 * place among the others stays right until the country's own data moves.
 */
export async function getEvidenceField(): Promise<EvidenceFieldRow[]> {
  const rows = await db
    .select({
      sourceId: ciResearchPanelRows.sourceId,
      indicatorId: ciResearchPanelRows.indicatorId,
      slug: jurisdictions.slug,
      name: readerNameColumn,
      value: ciResearchPanelRows.value,
    })
    .from(ciResearchPanelRows)
    .innerJoin(jurisdictions, eq(ciResearchPanelRows.jurisdictionId, jurisdictions.id))
    .where(
      and(
        eq(ciResearchPanelRows.releaseId, GOVERNANCE_EVIDENCE_RELEASE_ID),
        eq(ciResearchPanelRows.periodYear, GOVERNANCE_EVIDENCE_YEAR),
        eq(jurisdictions.type, "sovereign_state"),
        isNotNull(ciResearchPanelRows.value),
      ),
    )
    .orderBy(asc(ciResearchPanelRows.indicatorId), asc(readerNameColumn));
  return rows.flatMap(({ value, ...row }) => (value === null ? [] : [{ ...row, value }]));
}
