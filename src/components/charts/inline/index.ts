/**
 * Figures small enough to stand in a row of text or a cell. Each prints every
 * value it draws, so the words are its table, and the drawing itself is hidden
 * from assistive technology. The caller names the publisher beside it.
 */
import "@/components/charts";
import "./inline.css";

export { AgeBars, type AgeBarsProps } from "./AgeBars";
export { AmountBars, type AmountBarsProps, type InlineAmount } from "./AmountBars";
export { PartsBar, type PartsBarProps, type InlinePart } from "./PartsBar";
export { SeatMeter, type SeatMeterProps } from "./SeatMeter";
export { YearRun, type YearRunProps, type YearPoint } from "./YearRun";
export type { ItemAttributes } from "./item";
