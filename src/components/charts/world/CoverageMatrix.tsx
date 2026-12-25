import type { CSSProperties, ReactNode } from "react";

import { CHART_SEQUENTIAL } from "@/lib/charts/palette";
import { ChartFigure } from "../ChartFigure";
import { Legend } from "../Legend";
import { PlotLabel } from "../marks";

export interface MatrixGroup {
  id: string;
  label: string;
  /** For the column heads of the narrow layout, when the name is long. */
  short?: string;
  /** How many things a full cell holds. */
  size: number;
  /** How many of them have a value, by field id. */
  held: Readonly<Record<string, number>>;
}

export interface CoverageMatrixProps {
  id?: string;
  title: string;
  headingLevel?: 2 | 3 | 4;
  description: ReactNode;
  source: ReactNode;
  notes?: ReactNode;
  /** What is counted, in the plural: "states". */
  unit: string;
  /** Heading of the group column in the table: "Continent". */
  groupLabel: string;
  groups: readonly MatrixGroup[];
  fields: readonly { id: string; label: string }[];
}

const GAP_STEPS = [
  { upTo: 0, label: "None missing" },
  { upTo: 0.05, label: "Up to 5%" },
  { upTo: 0.25, label: "6 to 25%" },
  { upTo: 0.5, label: "26 to 50%" },
  { upTo: 1, label: "More than half" },
] as const;

const COLORS = [undefined, ...CHART_SEQUENTIAL.slice(0, 4)];

/** 0 when nothing is missing, then 1 to 4 by the share that is. */
export const gapStep = (missing: number, size: number): number =>
  missing === 0 ? 0 : GAP_STEPS.findIndex(({ upTo }, i) => i > 0 && missing / size <= upTo + 1e-9);

/**
 * What a collection still lacks, by group and field. The shade and the number
 * are both what is missing, so a full collection is a blank grid. It grades
 * the records, not the groups. The narrow layout turns the grid on its side.
 */
export function CoverageMatrix({ id, title, headingLevel, description, source, notes, unit, groupLabel, groups, fields }: CoverageMatrixProps) {
  const cells = groups.flatMap((group, row) =>
    fields.map((field, column) => {
      const held = group.held[field.id];
      if (!Number.isInteger(held) || held < 0 || held > group.size) {
        throw new RangeError(`${group.label}, ${field.label}: ${held} of ${group.size} cannot be held`);
      }
      const missing = group.size - held;
      return { id: `${group.id} ${field.id}`, group, field, row, column, held, missing, step: gapStep(missing, group.size) };
    }),
  );
  return (
    <ChartFigure
      id={id}
      title={title}
      headingLevel={headingLevel}
      description={description}
      source={source}
      notes={notes}
      legend={
        <Legend
          title={`Share of ${unit} missing`}
          items={GAP_STEPS.map(({ label }, i) => ({ label, color: COLORS[i] ?? "var(--world-full)" }))}
        />
      }
      table={{
        columns: [{ label: groupLabel }, { label: `All ${unit}`, numeric: true }, ...fields.map(({ label }) => ({ label, numeric: true }))],
        rows: groups.map((group) => ({ id: group.id, cells: [group.label, group.size, ...fields.map((field) => group.held[field.id])] })),
      }}
      marks={cells.map(({ id: cell, group, field, held, missing }) => ({
        id: cell,
        title: `${field.label}, ${group.label}`,
        rows: [
          { label: "Missing", value: String(missing) },
          { label: "Held", value: `${held} of ${group.size}` },
        ],
      }))}
    >
      <div className="world-matrix" style={{ "--world-groups": groups.length, "--world-fields": fields.length } as CSSProperties} aria-hidden="true">
        {fields.map((field, column) => (
          <div key={field.id} className="world-matrix__field" style={{ "--world-at": column + 2 } as CSSProperties}>{field.label}</div>
        ))}
        {groups.map((group, row) => (
          <div key={group.id} className="world-matrix__group" style={{ "--world-at": row + 2 } as CSSProperties}>
            <span data-full="">{group.label}</span>
            <span data-short="">{group.short ?? group.label}</span> <span className="world-matrix__size">{group.size}</span>
          </div>
        ))}
        {cells.map(({ id: cell, row, column, missing, step }) => (
          <div
            key={cell}
            className="world-matrix__cell"
            data-mark={cell}
            data-step={step}
            style={{ "--world-row": row + 2, "--world-column": column + 2, "--chart-mark": COLORS[step] } as CSSProperties}
          >
            <PlotLabel x={50} y={50} onFill={COLORS[step]} soft={step === 0}>{missing}</PlotLabel>
          </div>
        ))}
      </div>
    </ChartFigure>
  );
}
