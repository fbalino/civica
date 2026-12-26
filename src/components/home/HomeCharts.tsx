"use client";

/**
 * Chart-kit previews drawn on the server into HTML and hydrated from their
 * bare data props, so dense SVG marks do not travel a second time inside the
 * RSC payload (same pattern as country/[slug]/_sections/figures.tsx).
 */
export { Beeswarm as HomeBeeswarm, MeasureRows as HomeMeasureRows } from "@/components/charts/distribution";
export { IndicatorPanels as HomeIndicatorPanels } from "@/components/charts/time";
export { ElectionCalendar as HomeElectionCalendar } from "@/components/charts/world";
