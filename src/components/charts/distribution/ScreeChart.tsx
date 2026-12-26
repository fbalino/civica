import { ChartFigure, PlotBar, RowPlot, type FigureText } from "@/components/charts";
import { CHART_CONTEXT, CHART_AMOUNT, formatChartValue, linearScale } from "@/lib/charts";
import { figureNotes } from "./figure";

export interface PrincipalComponent {
  /** "PC1" */
  id: string;
  eigenvalue: number;
  /** Share of all variance, 0 to 1. */
  share: number;
}

export interface ScreeChartProps extends FigureText {
  /** In component order. */
  components: readonly PrincipalComponent[];
  /** Eigenvalue above which a component is kept. Kaiser's rule is 1. */
  threshold?: number;
}

const percent = (share: number) => formatChartValue(share * 100, { digits: 1, unit: "%" });
const eigen = (value: number) => formatChartValue(value, { digits: 2 });

/**
 * How much of the variance each component carries. Two panels with one axis
 * each: the eigenvalues against the threshold, and the shares added up, where
 * every bar starts at the end of the one before.
 */
export function ScreeChart({ components, threshold = 1, notes, about, ...text }: ScreeChartProps) {
  const running = components.map((_, i) => components.slice(0, i + 1).reduce((sum, { share }) => sum + share, 0));
  const x = linearScale({ domain: [0, Math.max(threshold, ...components.map(({ eigenvalue }) => eigenvalue))], nice: true, ticks: 4 });
  const cumulative = linearScale({ domain: [0, 100], ticks: [0, 25, 50, 75, 100], format: { unit: "%" } });
  const upTo = (i: number) => (i < 0 ? 0 : cumulative(Math.min(100, running[i] * 100)));
  return (
    <ChartFigure
      {...text}
      notes={notes}
      about={figureNotes(about, "In the second panel the thick part of a bar is what that component adds.")}
      table={{
        columns: [
          { label: "Component" },
          { label: "Eigenvalue", numeric: true },
          { label: "Share of variance", numeric: true },
          { label: "Added up", numeric: true },
        ],
        rows: components.map(({ id, eigenvalue, share }, i) => ({ id, cells: [id, eigen(eigenvalue), percent(share), percent(running[i])] })),
      }}
      marks={components.map(({ id, eigenvalue, share }, i) => ({
        id,
        title: id,
        rows: [
          { label: "Eigenvalue", value: eigen(eigenvalue) },
          { label: "Share of variance", value: percent(share) },
          { label: "Added up", value: percent(running[i]) },
        ],
      }))}
    >
      <div className="chart-panels chart-bars">
        <RowPlot
          x={{ scale: x, title: "Eigenvalue" }}
          rule={{ at: x(threshold), label: `Threshold, ${formatChartValue(threshold)}`, over: true }}
          rows={components.map(({ id, eigenvalue }) => ({
            id,
            label: id,
            value: eigen(eigenvalue),
            marks: <PlotBar x0={x(0)} x1={x(eigenvalue)} thickness={12} />,
          }))}
        />
        <RowPlot
          x={{ scale: cumulative, title: "Share of variance, added up" }}
          rows={components.map(({ id }, i) => ({
            id,
            label: id,
            value: percent(running[i]),
            marks: (
              <>
                <PlotBar x0={0} x1={upTo(i - 1)} thickness={4} color={CHART_CONTEXT} />
                <PlotBar x0={upTo(i - 1)} x1={upTo(i)} thickness={12} color={CHART_AMOUNT} />
              </>
            ),
          }))}
        />
      </div>
    </ChartFigure>
  );
}
