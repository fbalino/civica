/**
 * The chart kit. Always import from here: this entry loads the kit's
 * stylesheet, so a chart can never mount unstyled.
 */
import "@/app/styles/charts.css";

export { Axis, Grid, type AxisSpec } from "./Axis";
export { ChartArrival } from "./arrival";
export { ChartFigure, type ChartAbsence, type ChartFigureProps, type ChartTable, type FigureText } from "./ChartFigure";
export { Legend, type LegendItem } from "./Legend";
export {
  HatchPattern,
  PlotAnchor,
  PlotArea,
  PlotBar,
  PlotDot,
  PlotLabel,
  PlotLine,
  type PlotLabelProps,
} from "./marks";
export { axisGutter, Plot, type EndLabel, type PlotProps, type PlotRule, type PlotSpan } from "./Plot";
export { RowPlot, type PlotRow, type RowPlotProps } from "./RowPlot";
export type { ChartMark, ChartMarkRow } from "./ReadoutBubble";
