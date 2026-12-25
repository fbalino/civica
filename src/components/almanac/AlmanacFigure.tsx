import type { ReactNode } from "react";

import { InfoTip } from "@/components/editorial/Tooltip";
import { SourceCard } from "@/components/sources/SourceCard";
import { asSet, dated, yearText } from "@/lib/almanac/amount";
import type { Leaf } from "@/lib/almanac/read";
import { growthMethodologyTooltip } from "@/lib/data/growth-methodology";
import { factFormat, factNumber } from "@/lib/factbook/reconcile/fact-format";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import { publisherWords } from "@/lib/factbook/reconcile/reader-language";
import { projectionBeside } from "@/lib/factbook/reconcile/publisher-projections";
import { seriesBasis } from "@/lib/factbook/reconcile/series-basis";
import { shownBasis, shownProjection, shownWhen, sourcesDiffer } from "@/lib/factbook/reconcile/source-comparison";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";

/** The resolver's outcome for each fact the page may show, by fact key. */
export type ReconciledFacts = Readonly<Record<string, ResolverOutput>>;

const FACTBOOK = "cia_factbook";

/** Whether two publishers print different figures for the year shown. */
export const differs = (leaf: Leaf, facts: ReconciledFacts): boolean => {
  const output = leaf.factKey ? facts[leaf.factKey] : undefined;
  return output?.canonical != null && sourcesDiffer(output, leaf.factKey);
};

interface Reconciled {
  /** True when the figure shown is another publisher's than the Factbook. */
  byAnother: boolean;
  /** The figure with its sources. Only when it is another publisher's. */
  figure: ReactNode;
  /** What it counts, when the figure does not say. */
  unit: string | null;
  /** "World Bank, 2025", and what the figure counts where publishers count differently. */
  by: string;
  /** A figure the Factbook itself prints, as the control that opens its sources. */
  sourced: (value: string) => ReactNode;
}

/** The value Civica shows for a fact the Factbook also prints. Null when Civica holds no other record of it. */
export function reconciledValue(leaf: Leaf, name: string, facts: ReconciledFacts): Reconciled | null {
  const factKey = leaf.factKey;
  const output = factKey ? facts[factKey] : undefined;
  const shown = output?.canonical;
  if (!factKey || !output || !shown) return null;
  const number = factNumber({ ...shown, factKey });
  const source = factSourceRefOf(output, factKey);
  const sourced = (value: string) => <SourceCard source={source} label={name} value={value} />;
  if (number === null || shown.sourceId === FACTBOOK) return { byAnother: false, figure: null, unit: null, by: "", sourced };
  const format = factFormat(factKey);
  const measured = growthMethodologyTooltip(shown.growthMethodology);
  const when = [shownWhen(output), shown.valueType === "projected" ? "forecast" : null].filter(Boolean).join(" ");
  return {
    byAnother: true,
    figure: (
      <>
        {sourced(format.value(number))}
        {measured ? <InfoTip content={measured} label={`${name}, how this figure is measured`} /> : null}
      </>
    ),
    unit: format.unit,
    by: [publisherWords(shown.sourceId).name, when, projectionBeside(shownProjection(output, factKey), shown.sourceId), shownBasis(output, factKey)].filter(Boolean).join(", "),
    sourced,
  };
}

/** What the Factbook's own figure counts, after a comma, where publishers count differently. */
export function factbookBasis({ factKey }: Leaf, facts: ReconciledFacts): string {
  const page = factKey ? facts[factKey]?.all.find(({ sourceId }) => sourceId === FACTBOOK)?.sourceUrl : null;
  const basis = factKey ? seriesBasis(factKey, FACTBOOK, page) : null;
  return basis ? `, ${basis}` : "";
}

/**
 * What the Factbook prints for the same fact, under the figure Civica shows.
 * `bySex`: its own male and female figures follow, and they are parts of this
 * total and not of the other publisher's above.
 */
export function PrintedByFactbook({ leaf, facts, bySex = false }: { leaf: Leaf; facts: ReconciledFacts; bySex?: boolean }) {
  const printed = dated(leaf.text);
  return (
    <span className="almanac-by">
      CIA World Factbook: {asSet(printed.text)}
      {printed.year ? `, ${yearText(printed)}` : null}
      {factbookBasis(leaf, facts)}
      {bySex ? "; of this:" : null}
    </span>
  );
}

/** A reconciled fact the Factbook does not print, beside the row it belongs to. */
export function AlsoShown({ factKey, label, facts }: { factKey: string; label: string; facts: ReconciledFacts }) {
  const also = reconciledValue({ id: factKey, field: "", text: "", note: false, factKey }, label, facts);
  return also?.byAnother ? (
    <div className="almanac-note">
      {label}: {also.figure} {also.unit} {also.by}
    </div>
  ) : null;
}
