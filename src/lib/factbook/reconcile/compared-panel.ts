import type { FactSourcePanel, FactSourcePanelRow } from "@/lib/api/contract/fact-source-panel";

/** What the comparison of a fact's sources draws and says of each record. The stored fields beside them are the API's. */
const ROW_FIELDS = ["id", "sourceId", "publisher", "role", "isProjected", "isRejected", "valueStatus", "display", "number", "year", "when", "basis", "projection", "remark", "pageUrl", "relationship", "producingFamily", "independentEligible"] as const satisfies readonly (keyof FactSourcePanelRow)[];

export type ComparedRow = Pick<FactSourcePanelRow, (typeof ROW_FIELDS)[number]>;
/** The part of a `FactSourcePanel` that `SourceComparison` reads. A whole panel fits too. */
export interface ComparedPanel {
  factKey: string;
  rows: readonly ComparedRow[];
  comparison: FactSourcePanel["comparison"];
}

/**
 * That part alone, for a list that crosses to the browser as data: the audit
 * trail of twenty facts would otherwise travel with every page and be read by
 * nobody. A reader who asks for it gets it from the panel's own address.
 */
export const comparedPart = ({ factKey, rows, comparison }: FactSourcePanel): ComparedPanel => ({
  factKey,
  rows: rows.map((row) => Object.fromEntries(ROW_FIELDS.map((field) => [field, row[field]])) as ComparedRow),
  comparison,
});
