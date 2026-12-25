import type { z } from "zod";

/**
 * Raw rows of a `db.execute(sql…)` result. The Neon HTTP driver returns
 * `{ rows }`; the PGlite test driver and mocked clients may return the array
 * itself.
 */
export function resultRows(result: unknown): Array<Record<string, unknown>> {
  const rows = Array.isArray(result)
    ? result
    : (result as { rows?: unknown } | null | undefined)?.rows;
  return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : [];
}

/**
 * Rows of a raw SQL result, checked against `schema`. A renamed or retyped
 * SQL column fails here instead of reaching a page as `undefined`.
 */
export function parseRows<Schema extends z.ZodType>(
  result: unknown,
  schema: Schema,
): Array<z.output<Schema>> {
  return schema.array().parse(resultRows(result));
}

/** ISO timestamp of a raw SQL or driver date, or null when absent/invalid. */
export function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
