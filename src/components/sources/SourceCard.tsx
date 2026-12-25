"use client";

import { useState } from "react";

import { Popover } from "@/components/editorial/Popover";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import type { FactSourceRef } from "@/lib/factbook/reconcile/fact-panel-model";
import { factPanelMatchesPage } from "@/lib/factbook/reconcile/fact-panel-currency";
import { METHOD_RULES, SourceCardBody } from "./SourceCardBody";
import { useFactSourcePanel } from "./useFactSourcePanel";
import "./sources.css";

export interface SourceCardProps {
  /** From `factSourceRefOf(output, factKey)`. */
  source: FactSourceRef;
  /** What the figure is, as the page calls it: "Population". */
  label: string;
  /** The figure as the page prints it. */
  value: string;
  /** Its unit, when the figure does not say it: "years". It belongs to the figure, so the two dots come after it. */
  unit?: string | null;
  /** `false` where a `SourceComparison` stands right by it and says the same. */
  mark?: boolean;
  /** Said with the label where the page is about several countries. */
  place?: string;
  /** Where the figure leads without scripts: its full comparison on this page, when there is one. */
  href?: string;
  /** Records already at hand, so that nothing is fetched. */
  panel?: FactSourcePanel;
}

/**
 * A reconciled figure and the card that explains it. The figure itself is the
 * control: rest on it, press it, or tap it. Two dots stand after it when two
 * publishers give different figures for the year shown.
 */
export function SourceCard({ source, label, value, unit = null, mark = true, place, href = METHOD_RULES, panel }: SourceCardProps) {
  const [open, setOpen] = useState(false);
  const fetched = useFactSourcePanel(source.jurisdictionId, source.factKey, open && !panel);
  const state = panel ? ({ status: "ready", panel } as const) : fetched.state;
  const name = place ? `${label}, ${place}` : label;
  const dots = mark && source.differs;
  return (
    <Popover
      label={name}
      hover
      href={href}
      onOpenChange={setOpen}
      triggerClassName="source-figure"
      triggerLabel={`${name}: ${unit ? `${value} ${unit}` : value}${source.differs ? ", sources differ" : ""}${source.isDisputed ? ", under review" : ""}`}
      trigger={
        <>
          <span className="source-figure__value">
            {unit ? (
              <>
                {value}&nbsp;<span className="source-figure__unit">{dots ? <WithMark words={unit} /> : unit}</span>
              </>
            ) : dots ? (
              <WithMark words={value} />
            ) : (
              value
            )}
          </span>
          {source.isDisputed ? <span className="source-figure__review">under review</span> : null}
        </>
      }
    >
      <SourceCardBody
        value={value}
        unit={unit}
        when={source.when}
        state={state}
        outdated={state.status === "ready" && !factPanelMatchesPage(source, state.panel)}
        onRetry={fetched.retry}
      />
    </Popover>
  );
}

/** Two dots after the last word, on its line: the figure shown, and one that is not. */
function WithMark({ words }: { words: string }) {
  const last = words.lastIndexOf(" ") + 1;
  return (
    <>
      {words.slice(0, last)}
      <span className="source-figure__end">
        {words.slice(last)}
        <span className="source-figure__differs" aria-hidden="true">
          <i />
          <i />
        </span>
      </span>
    </>
  );
}
