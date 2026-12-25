/**
 * Forms for one value per country, many countries at once, and shares. Each
 * takes data and the figure's words, and returns a whole `ChartFigure` with its
 * key, limits, readout and table.
 */
import "@/components/charts";
import "./distribution.css";

export { AreaCompare, type AreaCompareProps, type AreaRow } from "./AreaCompare";
export { BarCell, BarList, type BarListProps, type BarRow } from "./BarList";
export { Beeswarm, type BeeswarmProps } from "./Beeswarm";
export type { NativeScale } from "./figure";
export { IntervalRows, MeasureRows, type Estimate, type IntervalRowsProps, type Measure, type MeasureRowsProps } from "./IntervalRows";
export { exclusionText, partyPositions, type PartyPosition } from "./party-positions";
export { PartyScatter, type PartyAxis, type PartyScatterProps } from "./PartyScatter";
export { ScreeChart, type PrincipalComponent, type ScreeChartProps } from "./ScreeChart";
export { StripDistribution, type Strip, type StripDistributionProps } from "./StripDistribution";
export type { CountryValue } from "./summary";
export { WeightsBar, type Weight, type WeightsBarProps } from "./WeightsBar";
