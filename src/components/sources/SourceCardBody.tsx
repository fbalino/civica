"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { SourceKey, SourceLanes, unusedValue } from "@/components/charts/sources";
import { Button } from "@/components/editorial/Button";
import type { FactSourcePanel, FactSourcePanelRow } from "@/lib/api/contract/fact-source-panel";
import { sourceRightsDisclosure, sourceTermsInWords } from "@/lib/data/sources";
import { RecordHistory } from "./RecordHistory";
import { SourceSteps } from "./SourceSteps";
import type { FactSourcePanelState } from "./useFactSourcePanel";

export const METHOD_PAGE = "/country/methodology/reconciliation";
/** Where that page says the rule in brief. */
export const METHOD_RULES = `${METHOD_PAGE}#how-civica-chooses`;

/** Longer than this, a value is a phrase and takes the size of one. */
const FIGURE = 24;

export interface SourceCardBodyProps {
  /** The figure as the page prints it. It heads the card before anything has loaded. */
  value: string;
  unit?: string | null;
  /** The year or month it is for. */
  when: string | null;
  state: FactSourcePanelState;
  /** The page was made before the records below last changed. */
  outdated?: boolean;
  onRetry: () => void;
}

/** What a source card says under its name, in reading order. It fetches nothing itself, so any state can be shown. */
export function SourceCardBody({ value, unit = null, when, state, outdated = false, onRetry }: SourceCardBodyProps) {
  const panel = state.status === "ready" ? state.panel : null;
  const shown = panel?.rows.find((row) => row.role === "shown");
  // The record prints the figure in full where the page may have shortened it.
  // Words keep the page's own capitals, so the headline does not change under the reader.
  const figure = shown && !outdated && shown.display.toLowerCase() !== value.toLowerCase() ? shown.display : value;
  const measured = shown && !outdated ? panel?.comparison.unit : unit;
  const said = shown && !outdated ? (shown.year === null ? null : shown.when) : when;
  const date = said === null || figure.length > FIGURE ? said : said.startsWith("forecast") ? said : `in ${said}`;
  return (
    <div className="source-card" aria-busy={state.status === "loading"}>
      <p className="source-card__figure" data-long={figure.length > FIGURE ? "" : undefined}>
        <b>{panel && !shown ? "No value" : figure}</b>
        {measured && !(panel && !shown) ? <span> {measured}</span> : null}
        {date && !(panel && !shown) ? <> <span className="source-card__quiet source-card__date">{date}</span></> : null}
      </p>
      {state.status === "loading" ? (
        <>
          <p role="status">Loading the sources.</p>
          <div className="source-card__waiting" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </>
      ) : null}
      {state.status === "error" ? (
        <div role="alert">
          <p>The sources could not be loaded. The figure stays as it is.</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
      {panel ? <Sources panel={panel} outdated={outdated} /> : null}
    </div>
  );
}

function Sources({ panel, outdated }: { panel: FactSourcePanel; outdated: boolean }) {
  const { rows, comparison, methodology } = panel;
  const compiled = (row: FactSourcePanelRow) => row.role === "measurement" && !row.independentEligible;
  const unused = rows.filter((row) => row.role === "not_used");
  const compilations = rows.filter(compiled);
  return (
    <>
      {outdated ? (
        <p className="source-card__notice">This record changed after the page was made. The sources below are current; the page follows tonight.</p>
      ) : null}
      {panel.isDisputed ? (
        <p className="source-card__notice">
          <Link href={`${METHOD_PAGE}#disputes`}>Under review</Link>. The earlier value stays until it is settled.
        </p>
      ) : null}
      <p className="source-card__why">{comparison.choice.sentence}</p>
      <SourceLanes panel={panel} />
      <Gap spread={comparison.spread} finding={comparison.finding} />
      <Records rows={rows.filter((row) => row.role !== "not_used" && !compiled(row))} />
      <Records rows={compilations} title={compilations.length === 1 ? "Compilation, not independent evidence" : "Compilations, not independent evidence"} />
      <Records rows={unused} title="Not used" />
      <div className="source-card__foot">
        <EveryStep panel={panel} />
        <p className="source-card__quiet">
          <Link href={METHOD_RULES}>How Civica chooses</Link>, {methodology.version}
          {methodology.isBeta ? " beta" : ""}
        </p>
      </div>
    </>
  );
}

/** The gap is Civica's arithmetic on the publishers' figures, and says so. */
function Gap({ spread: { kind }, finding }: Pick<FactSourcePanel["comparison"], "spread" | "finding">) {
  if (kind === "same") return <p className="source-card__quiet">{finding}.</p>;
  if (kind !== "apart") return null;
  return <p className="source-card__quiet">{finding}, a Civica calculation.</p>;
}

function Records({ rows, title }: { rows: readonly FactSourcePanelRow[]; title?: string }) {
  if (rows.length === 0) return null;
  return (
    <>
      {title ? <p className="source-card__group">{title}</p> : null}
      <ul className="source-card__records">
        {rows.map((row) => {
          const figure = row.role === "not_used" ? unusedValue(row) : row.display;
          return (
            <li key={row.id} data-shown={row.role === "shown" ? "" : undefined} data-long={row.display.length > FIGURE ? "" : undefined}>
              <SourceKey publisher={row.publisher} role={row.role} forecast={row.isProjected} />
              <span>
                <Publisher row={row}>{row.publisher}</Publisher> <span className="source-card__when">{row.year === null ? null : row.when}</span>
              </span>
              {figure === null ? null : <b>{figure}</b>}
              {row.remark ? <span className="source-card__remark">{row.remark}</span> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Publisher({ row, children }: { row: FactSourcePanelRow; children: ReactNode }) {
  return row.pageUrl ? (
    <a href={row.pageUrl} rel="external noreferrer" target="_blank">
      {children}
    </a>
  ) : (
    <>{children}</>
  );
}

function EveryStep({ panel }: { panel: FactSourcePanel }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      onToggle={({ currentTarget: details }) => {
        setOpen(details.open);
        // The steps are longer than the card: bring the first one to its top.
        const scroller = details.open ? details.closest("[data-scroller]") : null;
        scroller?.scrollBy({
          top: details.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      }}
    >
      <summary>Every step</summary>
      <SourceSteps steps={panel.comparison.steps} />
      <h2>Editions and terms</h2>
      <ul className="source-card__quiet">
        {panel.rows.map((row) => {
          const rights = sourceRightsDisclosure(row.sourceId);
          return (
            <li key={row.id}>
              {row.publisher}
              {row.edition ? `, ${row.edition}` : null}
              {row.fileUrl ? (
                <>
                  , <a href={row.fileUrl}>data file</a>
                </>
              ) : null}
              . <a href={rights.termsUrl}>{sourceTermsInWords(rights)}</a>.
            </li>
          );
        })}
      </ul>
      {open && panel.canonicalId ? <RecordHistory recordId={panel.canonicalId} /> : null}
    </details>
  );
}
