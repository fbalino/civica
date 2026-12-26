import type { ReactNode } from "react";

import { notOnScale, OffScale, SourceKey, SourceRows, unusedValue } from "@/components/charts/sources";
import { ChartFigure, type ChartTable } from "@/components/charts";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { joinWords } from "@/lib/charts/words";
import type { ComparedPanel, ComparedRow } from "@/lib/factbook/reconcile/compared-panel";
import { bySpread } from "@/lib/factbook/reconcile/comparison-order";
import { familyWords, possessive, publisherWords, RELATIONSHIPS } from "@/lib/factbook/reconcile/reader-language";
import type { SourceRelationship } from "@/lib/factbook/reconcile/source-independence";
import { capital } from "@/lib/text/case";
import { SourceSteps } from "./SourceSteps";
import "./sources.css";

export interface SourceComparisonProps {
  /** From `buildFactSourcePanel(factKey, output)`. */
  panel: ComparedPanel;
  /**
   * `inline`: a few words beside a value. `row`: a line in a list that opens
   * to the figure. `figure`: the records on one scale, with the reason.
   */
  size: "inline" | "row" | "figure";
  /** The country, where one page compares several. */
  place?: string;
  /** `inline`: the full comparison on this page. */
  href?: string;
  /** `row`: open from the start. */
  open?: boolean;
  /** `row`: its anchor, where one page compares the same fact for several countries. */
  id?: string;
  /** The page's `SourceMark` for the gap, which is Civica's arithmetic. Without it the words say so. */
  gapMark?: ReactNode;
  /** The page's own line of sources. Without it the publishers are named. */
  source?: ReactNode;
}

/**
 * How several publishers give one fact, and why one of them is shown. The
 * three sizes read the same panel, so they cannot disagree. Agreement is
 * described and never scored.
 */
export function SourceComparison({ panel, size, place, href, open, id, gapMark, source }: SourceComparisonProps) {
  if (size === "inline") return <Inline panel={panel} href={href} gapMark={gapMark} />;
  if (size === "figure") return <Figure panel={panel} place={place} gapMark={gapMark} source={source} headingLevel={3} />;
  const { comparison, factKey } = panel;
  const shown = panel.rows.find((row) => row.role === "shown");
  const unused = panel.rows.filter((row) => row.role === "not_used").length;
  return (
    <details className="source-row" open={open}>
      <summary>
        <b>{comparison.title}</b>
        <span className="source-row__value">
          {shown?.display ?? "No value"}
          {shown && comparison.unit ? <span className="source-row__unit">&nbsp;{comparison.unit}</span> : null}
        </span>
        <span>{shown ? [shown.year === null ? null : shown.when, shown.publisher].filter(Boolean).join(", ") : null}</span>
        <span>
          <Pips count={comparison.sources} /> {comparison.sources} {comparison.sources === 1 ? "source" : "sources"}
          {unused > 0 ? `, ${unused} not used` : null}
        </span>
        <span>{SPREADS[comparison.spread.kind](panel)}</span>
      </summary>
      {/* The anchor is inside the fold, so a link to it opens the row, without scripts too. */}
      <div id={id ?? comparisonId(factKey)} className="source-row__body">
        <Figure panel={panel} place={place} gapMark={gapMark} source={source} headingLevel={4} />
      </div>
    </details>
  );
}

/** The anchor of a fact's row, for figures that link to it. */
export const comparisonId = (factKey: string) => `sources-${factKey.replaceAll("_", "-")}`;

/** Every figure compared for that year is one producer's, so none of them confirms or contradicts another. The summary knows. */
const origin = ({ comparison }: ComparedPanel) => (/ from one producer$/.test(comparison.summary) ? ", one producer" : "");

const SPREADS: Record<ComparedPanel["comparison"]["spread"]["kind"], (panel: ComparedPanel) => string> = {
  apart: (panel) => `${panel.comparison.spread.amount} apart${origin(panel)}`,
  same: (panel) => `The same in ${panel.comparison.spread.year}${origin(panel)}`,
  years: () => "Different years",
  basis: () => "Different measures",
  words: () => "In words",
  alone: ({ comparison }) => (comparison.forecasts > 0 ? "Forecasts apart" : ""),
};

/** One dot for each record, the one shown filled. */
function Pips({ count }: { count: number }) {
  if (count < 1) return null;
  return (
    <span className="source-pips" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

function Inline({ panel: { comparison }, href, gapMark }: Pick<SourceComparisonProps, "panel" | "href" | "gapMark">) {
  return (
    <span className="source-inline">
      <Pips count={comparison.sources} />
      {href ? <a href={href}>{comparison.summary}</a> : comparison.summary}
      {comparison.differs ? (gapMark ?? ", a Civica calculation") : null}
    </span>
  );
}

const ROLES: Record<ComparedRow["role"], string> = {
  shown: "Shown",
  measurement: "Also held",
  forecast: "Forecast, kept apart",
  not_used: "Not used",
};

/** Who made the figure. A record's own remark says when it repeats another, or why it is not used. */
function originOf(row: ComparedRow): string {
  const origin = RELATIONSHIPS[row.relationship as SourceRelationship];
  if (row.role === "not_used") return row.remark ?? origin;
  // The UN's own services publish what its divisions produce: that is no repetition of somebody else.
  if (row.independentEligible) return row.remark ?? (row.sourceId === "un_data" ? capital(familyWords(row.producingFamily) ?? origin) : origin);
  return row.remark?.includes(origin) ? row.remark : [origin, row.remark].filter(Boolean).join(". ");
}

const RECORD_COLUMNS: readonly Column<ComparedRow>[] = [
  {
    id: "source",
    label: "Source",
    cell: (row) => (
      <span className="source-table__name">
        <SourceKey publisher={row.publisher} role={row.role} forecast={row.isProjected} />
        {row.pageUrl ? (
          <a href={row.pageUrl} rel="external noreferrer">
            {row.publisher}
          </a>
        ) : (
          row.publisher
        )}
      </span>
    ),
  },
  { id: "value", label: "Value", numeric: true, cell: (row) => (row.role === "not_used" ? (unusedValue(row) ?? "Not used") : row.display) },
  { id: "year", label: "Year", numeric: true, cell: (row) => (row.year === null ? "Not given" : row.when.replace("forecast for ", "")) },
  { id: "origin", label: "Where the figure comes from", cell: originOf },
  { id: "use", label: "On this page", cell: (row) => (row.role === "shown" && row.isProjected ? "Shown, a forecast" : ROLES[row.role]) },
];

/** The same columns for the chart's own table and for the one that stands alone when there is no chart. */
const chartTable = (rows: readonly ComparedRow[], caption: string, unit: string | null): ChartTable => ({
  caption,
  columns: RECORD_COLUMNS.map(({ id, label, numeric }) => ({ label: id === "value" && unit ? `${label}, ${unit}` : label, numeric })),
  rows: rows.map((row) => ({ id: row.id, cells: RECORD_COLUMNS.map((column) => column.cell(row)) })),
});

function Figure({ panel, place, gapMark, source, headingLevel }: Pick<SourceComparisonProps, "panel" | "place" | "gapMark" | "source"> & { headingLevel: 3 | 4 }) {
  const { rows, comparison } = panel;
  const shown = rows.find((row) => row.role === "shown");
  const Heading = `h${headingLevel}` as const;
  const caption = `${comparison.title}${place ? `, ${place}` : ""}: every record`;
  const projected = rows.filter((row) => row.projection !== null && row.role !== "not_used");
  const calculated = comparison.spread.kind === "apart" ? (gapMark ?? " The gap is a Civica calculation.") : null;
  const named = (used: boolean) => joinWords([...new Set(rows.filter((row) => (row.role !== "not_used") === used).map((row) => row.publisher))]);
  const publishers = source ?? [named(true) ? `Sources: ${named(true)}.` : "", named(false) ? `Held and not used: ${named(false)}.` : ""].filter(Boolean).join(" ");
  return (
    <div className="source-comparison">
      {comparison.ticks ? (
        <ChartFigure
          title={comparison.finding}
          headingLevel={headingLevel}
          description={
            <>
              {comparison.title}
              {comparison.unit && !comparison.title.toLowerCase().includes(comparison.unit) ? `, ${comparison.unit}` : null}.{calculated}
            </>
          }
          about={
            <p>
              The filled circle marks the reconciled value displayed on the page, hollow circles mark other observed measurements, and a diamond marks a publisher forecast.
              {projected.length > 0 ? ` ${projected.length === 1 ? "One circular mark is a projection" : `${projected.length} circular marks are projections`} as classified by the producing agency.` : null}
            </p>
          }
          source={publishers}
          table={chartTable(rows, caption, comparison.unit)}
          marks={rows
            .filter((row) => row.role !== "not_used")
            .map((row) => ({ id: row.id, title: row.publisher, rows: [{ label: row.when, value: row.display }], note: [ROLES[row.role], row.remark].filter(Boolean).join(". ") }))}
          startAt={shown?.id}
          offChart={notOnScale(panel).length > 0 ? <OffScale panel={panel} /> : undefined}
        >
          <SourceRows panel={panel} />
        </ChartFigure>
      ) : (
        <div className="source-comparison__records">
          <Heading>{comparison.finding}</Heading>
          <DataTable
            caption={caption}
            captionHidden
            columns={RECORD_COLUMNS.map((column) => (column.id === "value" && comparison.unit ? { ...column, meta: comparison.unit } : column))}
            rows={rows}
            rowKey={(row) => row.id}
            selected={shown?.id}
            narrow="stack"
          />
          <p className="source-comparison__source">{publishers}</p>
        </div>
      )}
      <div className="source-comparison__why">
        <Heading>{shown ? `Why ${possessive(publisherWords(shown.sourceId, shown.publisher).said)} figure is shown` : "Why no value is shown"}</Heading>
        <p>{comparison.choice.sentence}</p>
        <details>
          <summary>Every step</summary>
          <SourceSteps steps={comparison.steps} />
        </details>
      </div>
    </div>
  );
            }

            /**
 * The facts of one country that more than one publisher measures: those that
 * differ, widest gap first; those that agree after rounding; those that cannot
 * be compared, because the years or the measures differ.
 */
            export function SourceComparisonList({ panels, gapMark, headingLevel = 3 }: { panels: readonly ComparedPanel[]; gapMark?: ReactNode; headingLevel?: 3 | 4 }) {
  const Heading = `h${headingLevel}` as const;
  const { apart, same, other } = bySpread(panels);
  const groups = [
    { title: <>Different for the same year, widest gap first{gapMark ?? ", by Civica’s calculation"}</>, panels: apart },
    { title: "The same for the same year, after rounding", panels: same },
    { title: "Different years or measures, so no gap is given", panels: other },
  ];
  return groups.map((group, g) =>
    group.panels.length === 0 ? null : (
      <section key={g} className="source-list">
        <Heading>{group.title}</Heading>
        {group.panels.map((panel, i) => (
          <SourceComparison key={panel.factKey} panel={panel} size="row" gapMark={gapMark} open={g === 0 && i === 0} />
        ))}
      </section>
    ),
  );
            }
