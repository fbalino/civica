import { CHART_TEXT, estimateTextWidth, round2, spreadLabels, type PlacedLabel } from "@/lib/charts";

export interface ValueLabel {
  key: string;
  /** The value it names, in plot units. */
  at: number;
  label: string;
  /** Bold text runs wider. */
  strong?: boolean;
}

export interface StackedLabel extends ValueLabel, Pick<PlacedLabel, "dx" | "align"> {
  /** 0 is the line next to the marks. */
  line: number;
}

const SPACE = 12;
const BOLD = 1.08;
/** Line height of chart text, in pixels. */
export const LINE = CHART_TEXT.line;

const widthOf = ({ label, strong }: ValueLabel) => Math.ceil(estimateTextWidth(label) * (strong ? BOLD : 1));

/**
 * Names values along one side of a strip. Every label is kept: they share a
 * line while they fit, each moved by the least that keeps them apart and
 * inside the plot, and take another line when they do not. A label also stays
 * clear of the pointers that run past it from the lines further out.
 *
 * Offsets are worked out for a plot `width` pixels wide and hold at any greater
 * width, because widening only moves the values further apart.
 */
export function stackLabels(labels: readonly ValueLabel[], width: number): { lines: number; labels: StackedLabel[] } {
  const lines: ValueLabel[][] = [];
  for (const label of labels) {
    const line = lines[lines.length - 1];
    const taken = line?.reduce((sum, other) => sum + widthOf(other) + SPACE, 0) ?? Infinity;
    if (taken + widthOf(label) <= width) line.push(label);
    else lines.push([label]);
  }
  const placed = lines.flatMap((line, i) => {
    const pointers = lines.slice(i + 1).flat().map((label) => ({ ...label, key: `pointer ${label.key}`, label: "" }));
    // Half of the space hangs over each end of the plot, where nothing else is.
    const centres = spreadLabels(
      [...line, ...pointers].map((label) => ({ key: label.key, at: (label.at / 100) * width + SPACE / 2, size: widthOf(label) + SPACE })),
      width + SPACE,
    );
    return line.map((label): StackedLabel => {
      const value = (label.at / 100) * width;
      const centre = (centres.get(label.key) as number) - SPACE / 2;
      const half = widthOf(label) / 2;
      // Widths are upper estimates, so a label pushed to an end is set from that end.
      if (centre - half < 1) return { ...label, line: i, align: "start", dx: round2(centre - half - value) };
      if (centre + half > width - 1) return { ...label, line: i, align: "end", dx: round2(centre + half - value) };
      return { ...label, line: i, align: "center", dx: round2(centre - value) };
    });
  });
  return { lines: lines.length, labels: placed };
}
