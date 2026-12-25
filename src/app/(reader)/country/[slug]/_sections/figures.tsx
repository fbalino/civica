"use client";

/*
 * The kit figures of this page, behind a client boundary. The server still
 * draws them into the HTML; what changes is the copy of the page that React
 * receives beside it, which then holds a figure's data and not every one of
 * its marks a second time.
 */
export { BarList } from "@/components/charts/distribution";
export { ElectionRounds, GovernmentMap, SeatChart } from "@/components/charts/power";
export { IndicatorPanels, TenureTimeline } from "@/components/charts/time";
export { SourceComparisonList } from "@/components/sources/SourceComparison";
