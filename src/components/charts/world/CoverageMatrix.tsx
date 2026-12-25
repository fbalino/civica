import type { CSSProperties } from "react";

import { CHART_SEQUENTIAL, CHART_TINTS } from "@/lib/charts/palette";
import { ChartFigure, type FigureText } from "../ChartFigure";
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

export interface CoverageMatrixProps extends FigureText {
  /** What is counted, in the plural: "states". */
  unit: string;
  /** Heading of the group column in the table: "Continent". */
  groupLabel: string;
  groups: readonly MatrixGroup[];
  fields: readonly { id: string; label: string }[];
  /**
   * The number in a cell. `missing`, the default, suits a list of gaps.
   * `held` prints "6 of 37" for columns named by what they hold, in paler
   * shades, for a grid where most cells lack something. The shade is the share
   * missing in both.
   */
  counts?: "missing" | "held";
}

const GAP_STEPS = [
  { upTo: 0, label: "None missing" },
  { upTo: 0.05, label: "Up to 5%" },
  { upTo: 0.25, label: "6 to 25%" },
  { upTo: 0.5, label: "26 to 50%" },
  { upTo: 1, label: "More than half" },
] as const;

/** Every cell has a line around it and prints its number, so one missing record can be a whisper. */
const COLORS = {
  missing: [undefined, ...CHART_TINTS, CHART_SEQUENTIAL[1], CHART_SEQUENTIAL[3]],
  held: [undefined, ...CHART_TINTS, CHART_SEQUENTIAL[0], CHART_SEQUENTIAL[1]],
} as const;

/** Groups that fit as columns on a phone. */
const SIDE_BY_SIDE = 7;

/** 0 when nothing is missing, then 1 to 4 by the share that is. */
export const gapStep = (missing: number, size: number): number =>
  missing === 0 ? 0 : GAP_STEPS.findIndex(({ upTo }, i) => i > 0 && missing / size <= upTo + 1e-9);

/**
 * What a collection still lacks, by group and field. The shade is what is
 * missing, so a full collection is a blank grid. It grades
 * the records, not the groups. The narrow layout turns the grid on its side,
 * unless there are too many groups to stand beside one another.
 */
export function CoverageMatrix({ unit, groupLabel, groups, fields, counts = "missing", ...text }: CoverageMatrixProps) {
  const colors = COLORS[counts];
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
      {...text}
      legend={
        <Legend
          title={`Share of ${unit} missing`}
          items={GAP_STEPS.map(({ label }, i) => ({ label, color: colors[i] ?? "var(--world-full)" }))}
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
      <div className="world-matrix" data-turns={groups.length <= SIDE_BY_SIDE ? "" : undefined} style={{ "--world-groups": groups.length, "--world-fields": fields.length } as CSSProperties} aria-hidden="true">
        {fields.map((field, column) => (
          <div key={field.id} className="world-matrix__field" style={{ "--world-at": column + 2 } as CSSProperties}>{field.label}</div>
        ))}
        {groups.map((group, row) => (
          <div key={group.id} className="world-matrix__group" style={{ "--world-at": row + 2 } as CSSProperties}>
            <span data-full="">{group.label}</span>
            <span data-short="">{group.short ?? group.label}</span> <span className="world-matrix__size">{group.size}</span>
          </div>
        ))}
        {cells.map(({ id: cell, group, row, column, held, missing, step }) => (
          <div
            key={cell}
            className="world-matrix__cell"
            data-mark={cell}
            data-step={step}
            style={{ "--world-row": row + 2, "--world-column": column + 2, "--chart-mark": colors[step], "--at": Math.round((column / fields.length) * 100) / 100 } as CSSProperties}
          >
            <i className="world-matrix__fill" data-enter="fade" />
            <PlotLabel x={50} y={50} onFill={colors[step]} soft={step === 0 && counts === "missing"}>
              {counts === "missing" ? missing : <>{held}<span className="world-matrix__of"> of {group.size}</span></>}
            </PlotLabel>
          </div>
        ))}
      </div>
    </ChartFigure>
  );
}
