import {
  getFactKey,
  type FactKeyDefinition,
  type PlausibilityEnvelope,
} from "@/lib/factbook/reconcile/fact-keys";

export interface NumericValidationResult {
  accepted: boolean;
  reason: string | null;
}

/**
 * Resolve effective `[min, max]` plausibility bounds for an envelope.
 * Explicit `min`/`max` always win over generic `isPercent` (`[-1, 101]`)
 * and `isYear` (`[1500, 2100]`) defaults so legitimate negative growth
 * rates and >100% figures are not clamped away.
 */
export function resolvePlausibilityBounds(
  envelope: PlausibilityEnvelope,
): { min: number | undefined; max: number | undefined } {
  const min =
    envelope.min !== undefined
      ? envelope.min
      : envelope.isYear
        ? 1500
        : envelope.isPercent
          ? -1
          : undefined;
  const max =
    envelope.max !== undefined
      ? envelope.max
      : envelope.isYear
        ? 2100
        : envelope.isPercent
          ? 101
          : undefined;
  return { min, max };
}

/**
 * Shared plausibility-envelope checker used across CIA seeding, numeric
 * reconcile ETL adapters, and the resolver. Text-only facts pass; numeric
 * fact keys fail closed on missing/non-finite or out-of-envelope values.
 */
export function checkFactEnvelope(
  definition: FactKeyDefinition | undefined,
  numericValue: number | null | undefined,
): NumericValidationResult {
  const envelope = definition?.envelope;
  if (!envelope) return { accepted: true, reason: null };
  if (numericValue == null || !Number.isFinite(numericValue)) {
    return {
      accepted: false,
      reason: `numeric_parse_failed:${definition.key}`,
    };
  }

  const { min, max } = resolvePlausibilityBounds(envelope);
  if (
    (min !== undefined && numericValue < min) ||
    (max !== undefined && numericValue > max)
  ) {
    return {
      accepted: false,
      reason: `plausibility_envelope:${definition.key}:${numericValue}:[${min ?? "-inf"},${max ?? "inf"}]`,
    };
  }
  return { accepted: true, reason: null };
}

/** Validate a parsed candidate against the registered fact-key envelope.
 * Text-only facts pass. Numeric fact keys fail closed when parsing produced no
 * finite number, so an upstream prose/layout change is retained as rejected
 * evidence instead of becoming an active pseudo-measurement. */
export function validateFactNumeric(
  factKey: string,
  numericValue: number | null | undefined,
): NumericValidationResult {
  return checkFactEnvelope(getFactKey(factKey), numericValue);
}

/** Parse one leading quantity without allowing a scale word elsewhere in a
 * prose paragraph to modify an unrelated year. Percentage-of-GDP fields must
 * contain a single, unambiguous percentage tied to GDP. */
export function parseFactbookNumeric(
  text: string | null | undefined,
  expectedUnit = "",
): { value: number | null; unit: string; year: number | null; note: string } {
  if (!text) return { value: null, unit: "", year: null, note: "" };
  const yearMatch = text.match(/\((\d{4})\s*(?:est\.?|census)?\)/i);
  const year = yearMatch ? Number(yearMatch[1]) : null;
  const note = yearMatch?.[0] ?? "";

  if (/^%|%|percent/i.test(expectedUnit)) {
    const percentMatches = [...text.matchAll(/(-?\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*%|(-?\d+(?:\.\d+)?)\s*%/gi)];
    if (percentMatches.length !== 1 || percentMatches[0][2] != null) {
      return { value: null, unit: "%", year, note };
    }
    const match = percentMatches[0];
    const value = Number(match[3]);
    return { value: Number.isFinite(value) ? value : null, unit: "%", year, note };
  }

  const withoutNote = text.replace(/\(.*?\)/g, "").trim();
  const quantity = withoutNote.match(/^\s*\$?\s*(-?\d+(?:[,.]\d+)*)\s*(trillion|billion|million)?/i);
  if (!quantity) return { value: null, unit: "", year, note };
  const base = Number(quantity[1].replace(/,/g, ""));
  const scale = quantity[2]?.toLowerCase();
  const multiplier = scale === "trillion" ? 1e12 : scale === "billion" ? 1e9 : scale === "million" ? 1e6 : 1;
  const unit = withoutNote.trimStart().startsWith("$") ? "$" : /%\s*$/.test(withoutNote) ? "%" : "";
  const value = base * multiplier;
  return { value: Number.isFinite(value) ? value : null, unit, year, note };
}
