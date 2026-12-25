import type { ComparedPanel } from "./compared-panel";

const measured = ({ comparison }: ComparedPanel) => comparison.sources - comparison.forecasts;
const title = (a: ComparedPanel, b: ComparedPanel) => a.comparison.title.localeCompare(b.comparison.title);

/**
 * The facts more than one publisher measures, grouped by what can be said of
 * them. A gap is compared as a share of the figure shown, so that a tenth of a
 * year and a million people can stand in one order.
 */
export function bySpread<Panel extends ComparedPanel>(panels: readonly Panel[]): Record<"apart" | "same" | "other", Panel[]> {
  const several = panels.filter((panel) => measured(panel) > 1);
  const kind = (...kinds: ComparedPanel["comparison"]["spread"]["kind"][]) => several.filter((panel) => kinds.includes(panel.comparison.spread.kind));
  // A figure of zero has no share; its gap cannot be ranked, so it goes last.
  const share = (panel: ComparedPanel) => panel.comparison.spread.share ?? -1;
  return {
    apart: kind("apart").sort((a, b) => share(b) - share(a) || title(a, b)),
    same: kind("same").sort(title),
    other: kind("basis", "years", "words").sort(title),
  };
}
