import type { AtlasEntityChangeHistoryDocument } from "@/lib/atlas/change-history";
import { DATA_VALUE_STATUS_META, type DataValueStatus } from "@/lib/data/value-state";
import { CHANGED_FIELDS, editionWords, publisherWords, RECORD_USE } from "@/lib/factbook/reconcile/reader-language";
import { formatPublicDate } from "@/lib/i18n/presentation";
import type { FactRowStatus } from "@/lib/factbook/reconcile/types";

type FieldChange = AtlasEntityChangeHistoryDocument["events"][number]["changes"][number];

export interface ReaderChange {
  field: string;
  name: string;
  /** Null when the values are notes for reviewers or data for programs: that they changed is said, not what they hold. */
  values: { before: string; after: string } | null;
}

/** A stored value as words. Absence is said, never left blank. */
function valueWords(field: string, value: unknown): string {
  if (value === null || value === undefined) return "not recorded";
  if (value === "") return "empty";
  if (typeof value === "boolean") return value ? "yes" : "no";
  const text = String(value);
  // Five digits and more in groups, as everywhere else on the site.
  if (/^fact_value/.test(field) && /^-?\d{5,}(?:\.\d+)?$/.test(text)) {
    const [whole, rest] = text.split(".");
    return `${BigInt(whole).toLocaleString("en-US")}${rest ? `.${rest}` : ""}`;
  }
  if (field === "upstream_vintage_label") return editionWords(text) || text;
  if (field === "as_of" && /^\d{4}-\d{2}-\d{2}/.test(text)) return formatPublicDate(text.slice(0, 10), "long");
  if (field === "source_id") return publisherWords(text).name;
  if (field === "status") return RECORD_USE[text as FactRowStatus] ?? "not recorded";
  if (field === "value_status") return DATA_VALUE_STATUS_META[text as DataValueStatus]?.label.toLowerCase() ?? "not recorded";
  return text;
}

const UNPRINTED = new Set(["value_json", "value_status_reason", "status_reason"]);

/**
 * Every public field that changed, in words. Two are left out: a number that
 * repeats the printed value, and the import's own label. The label looks like
 * a version of the method that chose the figure and is not one: the importers
 * stamp v0.1 on every record they read again, whatever stood there before.
 */
export function describeChanges(changes: readonly FieldChange[]): ReaderChange[] {
  const printed = changes.some((change) => change.field === "fact_value");
  return changes
    .filter(({ field }) => field !== "methodology_version" && !(printed && field === "fact_value_numeric"))
    .map(({ field, before, after }) => ({
      field,
      name: CHANGED_FIELDS[field] ?? "Another detail",
      values: UNPRINTED.has(field) || !CHANGED_FIELDS[field] ? null : { before: valueWords(field, before), after: valueWords(field, after) },
    }));
}
