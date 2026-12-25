/**
 * Figures small enough to stand in a row of text or a cell. Each prints every
 * value it draws, so the words are its table, and the drawing itself is hidden
 * from assistive technology. The caller names the publisher beside it.
 */
import "@/components/charts";
import "./inline.css";

export { AgeBars } from "./AgeBars";
export { AmountBars } from "./AmountBars";
export { PartsBar, type InlinePart } from "./PartsBar";
export { SeatMeter } from "./SeatMeter";
export { SeatStrip } from "./SeatStrip";
export { YearRun } from "./YearRun";
export type { ItemAttributes } from "./item";
