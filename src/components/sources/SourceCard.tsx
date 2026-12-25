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
export function SourceCard({ source, label, value, place, href = METHOD_RULES, panel }: SourceCardProps) {
  const [open, setOpen] = useState(false);
  const fetched = useFactSourcePanel(source.jurisdictionId, source.factKey, open && !panel);
  const state = panel ? ({ status: "ready", panel } as const) : fetched.state;
  const name = place ? `${label}, ${place}` : label;
  return (
    <Popover
      label={name}
      hover
      href={href}
      onOpenChange={setOpen}
      triggerClassName="source-figure"
      triggerLabel={`${name}: ${value}${source.differs ? ", sources differ" : ""}${source.isDisputed ? ", under review" : ""}`}
      trigger={
        <>
          <span className="source-figure__value">{value}</span>
          {source.differs ? <DifferMark /> : null}
          {source.isDisputed ? <span className="source-figure__review">under review</span> : null}
        </>
      }
    >
      <SourceCardBody
        label={name}
        value={value}
        when={source.when}
        state={state}
        outdated={state.status === "ready" && !factPanelMatchesPage(source, state.panel)}
        onRetry={fetched.retry}
      />
    </Popover>
  );
}

/** The figure shown, and one that is not. */
const DifferMark = () => (
  <span className="source-figure__differs" aria-hidden="true">
    <i />
    <i />
  </span>
);
