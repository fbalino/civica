import type { GovernmentClassification } from "@/lib/government-taxonomy";

type Props = {
  classification: GovernmentClassification | null | undefined;
  compact?: boolean;
  showTitle?: boolean;
  showNote?: boolean;
};

function TaxonomyRow({
  label,
  value,
  compact,
}: {
  label: string;
  value: string;
  compact: boolean;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: compact ? "86px 1fr" : "108px 1fr",
        gap: compact ? 8 : 12,
        alignItems: "start",
      }}
    >
      <div
        style={{
          fontFamily: "var(--font-body)",
          fontWeight: "var(--font-weight-medium)",
          fontSize: compact ? "var(--text-12)" : "var(--text-12)",
          color: "var(--color-text-muted)",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: "var(--font-body)",
          fontSize: compact ? "var(--text-13)" : "var(--text-14)",
          lineHeight: 1.45,
          color: "var(--color-text-primary)",
        }}
      >
        {value}
      </div>
    </div>
  );
}

/**
 * Not rendered on any page. `regimeTypeLabel` is Civica's reconstruction of the
 * Bjornskov-Rode class from two of its columns, not the class the authors
 * publish, and it differs from theirs for 39 countries in the same year. It
 * stays in storage and in the public API until the owner decides about the
 * authors' own six-way class: decision 3 in plan/2026-12-25-overhaul-plan.md.
 * The ATL-032 test keeps it off every page.
 */
export function GovernmentTaxonomyBlock({
  classification,
  compact = false,
  showTitle = true,
  showNote = true,
}: Props) {
  if (!classification) return null;

  const rows = [
    classification.rawLabel
      ? { label: "Raw source", value: classification.rawLabel }
      : null,
    classification.regimeTypeLabel
      ? {
          label: "Regime type",
          value:
            classification.regimeYear != null
              ? `${classification.regimeTypeLabel} · ${classification.regimeYear}`
              : classification.regimeTypeLabel,
        }
      : {
          label: "Regime type",
          value: "Not yet coded from Bjornskov-Rode / CGV",
        },
    // Phase 3e (structural_family removal) — the structural-family
    // and structural-subtype labels were retired with the heuristic
    // taxonomy on 2026-05-02. The `government_form_description` slot
    // now lives on Phase F's canonical fact layer (read it via the
    // resolver in `@/lib/factbook/reconcile/api`). This block is no
    // longer the canonical home for that fact and stops emitting a
    // "Structure" row.
  ].filter(Boolean) as Array<{ label: string; value: string }>;

  return (
    <div
      style={{
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-sm)",
        padding: compact ? "12px 14px" : "16px 18px",
        background: "var(--color-surface-secondary)",
      }}
    >
      {showTitle ? (
        <div
          style={{
            fontFamily: "var(--font-body)",
            fontWeight: "var(--font-weight-medium)",
            fontSize: compact ? "var(--text-12)" : "var(--text-12)",
            color: "var(--color-text-muted)",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: compact ? 10 : 12,
          }}
        >
          Government taxonomy
        </div>
      ) : null}

      <div style={{ display: "grid", gap: compact ? 8 : 10 }}>
        {rows.map((row) => (
          <TaxonomyRow
            key={row.label}
            label={row.label}
            value={row.value}
            compact={compact}
          />
        ))}
      </div>

      {showNote && classification.overrideNote ? (
        <p
          style={{
            margin: compact ? "10px 0 0" : "12px 0 0",
            fontFamily: "var(--font-body)",
            fontSize: compact ? "var(--text-12)" : "var(--text-13)",
            lineHeight: 1.45,
            color: "var(--color-text-tertiary)",
          }}
        >
          {classification.overrideNote}
        </p>
      ) : null}
    </div>
  );
}
