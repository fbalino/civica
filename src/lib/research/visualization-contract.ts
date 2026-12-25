/**
 * Public-reader research-visualization contract.
 *
 * This is deliberately an inventory rather than a component registry. Each
 * record identifies the reader-facing visual that encodes research data and
 * points reviewers to the exact route/component that must keep its accessible
 * equivalent, provenance, missingness semantics, and rights-consistent data
 * access in sync. Interface icons, purely orientational basemaps, and native
 * semantic tables belong to their own accessibility contracts and are not
 * silently counted as research visualizations here.
 */

export type VisualizationDataAccess =
  | "permitted-download"
  | "on-page-table"
  | "rights-withheld";

export interface ResearchVisualizationContract {
  id: string;
  title: string;
  components: readonly string[];
  routes: readonly string[];
  equivalent: string;
  provenance: string;
  missingness: string;
  keyboard: string;
  dataAccess: VisualizationDataAccess;
  dataAccessPath: string;
}

export const RESEARCH_VISUALIZATION_CONTRACT: readonly ResearchVisualizationContract[] = [
  {
    id: "atlas-source-native-map",
    title: "Atlas source-native choropleth",
    components: [
      "src/components/atlas/AtlasMap.tsx",
      "src/components/charts/world/WorldMap.tsx",
      "src/components/charts/world/MapExplorer.tsx",
    ],
    routes: ["/atlas"],
    equivalent: "Table of every layer under the map, one row for each country",
    provenance: "Numbered notes with the publisher, edition, day read, and terms of each layer",
    missingness: "Map-eligible sovereign-state scope and explicit no-data rows",
    keyboard: "Arrow keys move between countries on the map; a country selector and the table are the complete non-pointer path",
    dataAccess: "permitted-download",
    dataAccessPath: "/downloads/civica-atlas-2026-07-11.json.gz",
  },
  {
    id: "index-methodology-weights",
    title: "Historical Civica Index dimension weights",
    components: ["src/app/(reader)/civica-index/methodology/page.tsx"],
    routes: ["/civica-index/methodology"],
    equivalent: "Dimension, weight, primary-source, and candidate-cross-check table",
    provenance: "Versioned Civica Index methodology and source-input record",
    missingness: "Candidate or unavailable dimensions are not presented as zero-weight components",
    keyboard: "No chart-only interaction; the complete table is native document content",
    dataAccess: "on-page-table",
    dataAccessPath: "#dimension-weights-table",
  },
  {
    id: "organization-membership-map",
    title: "Organization membership map",
    components: ["src/components/atlas/OrgDetailPanel.tsx"],
    routes: ["/organizations/[slug]"],
    equivalent: "The figure's own table of every country and its membership, and the member list by region with roles and years",
    provenance: "Per-organization publisher roster source and release capture",
    missingness: "Selected rosters name their coverage and never treat absence as non-membership",
    keyboard: "The complete roster is native document content and country links remain keyboard reachable",
    dataAccess: "rights-withheld",
    dataAccessPath: "/licensing#rights-manifest",
  },
  {
    id: "indicator-history",
    title: "Source-native indicator histories",
    components: ["src/components/ci/CountryTrendSection.tsx"],
    routes: ["/country/[slug]/civica-data"],
    equivalent: "Source-native observation table, including gaps and captured release",
    provenance: "Per-series source, freshness, and upstream release",
    missingness: "Unobserved years remain explicit gaps and never become zero",
    keyboard: "Series, range, and individual-year controls are keyboard reachable",
    dataAccess: "permitted-download",
    dataAccessPath: "/api/countries/{slug}/indicator-history?format=csv",
  },
  {
    id: "compare-indicator-history",
    title: "Compared indicator histories, one panel for each publisher",
    components: ["src/components/compare/CompareIndicatorHistory.tsx"],
    routes: ["/compare"],
    equivalent: "The chart's own table of every published year, by country and measure",
    provenance: "Publisher, reading date, and upstream release for each country and series",
    missingness: "A line stops where a year has no published value and never becomes zero",
    keyboard: "The chart is one slider over its years, and the years shown are radio buttons",
    dataAccess: "permitted-download",
    dataAccessPath: "/api/countries/{slug}/indicator-history?format=csv",
  },
  {
    id: "legislature-composition",
    title: "Legislature composition",
    components: [
      "src/components/factbook/FactbookLegislature.tsx",
      "src/components/compare/CompareChambers.tsx",
    ],
    routes: ["/country/[slug]/civica-data", "/compare"],
    equivalent: "The list under each chamber and the chart's own table, with every party's seats and share",
    provenance: "Composition source and captured date supplied by the chamber context",
    missingness:
      "No composition is a named ingest gap, never an empty chamber; seats without a reported party are drawn and counted as unattributed, never in a party colour",
    keyboard: "The chart is one tab stop whose arrow keys read the parties in order",
    dataAccess: "rights-withheld",
    dataAccessPath: "/licensing#rights-manifest",
  },
  {
    id: "party-ideology",
    title: "Party positions, V-Party",
    components: [
      "src/components/parties/PartyPositions.tsx",
      "src/components/parties/PartyExplorer.tsx",
    ],
    routes: ["/parties"],
    equivalent: "The figure's own table with every party, its position and coding year, or the reason it is not drawn",
    provenance: "Per-party composition and V-Party source disclosures",
    missingness: "Parties without a displayable position, and those placed before 2010, stay named and unplotted, each with its reason",
    keyboard: "Filters and plotted-party focus targets are keyboard reachable",
    dataAccess: "rights-withheld",
    dataAccessPath: "/licensing#rights-manifest",
  },
  {
    id: "leader-tenure",
    title: "Current-officeholder tenure timeline",
    components: [
      "src/components/factbook/FactbookLeaders.tsx",
    ],
    routes: ["/country/[slug]/civica-data"],
    equivalent: "The chart's own table: name, office, start of the present term, and time in office",
    provenance: "Wikidata source freshness shown with the leadership roster",
    missingness: "A person without a start date is named under the chart and gets no bar",
    keyboard: "One tab stop with arrow keys between people; the table is native document content",
    dataAccess: "permitted-download",
    dataAccessPath: "/api/countries/{slug}/leaders",
  },
  {
    id: "index-history",
    title: "Civica Index country estimate and history",
    components: [
      "src/components/country/CivicaIndexPanel.tsx",
      "src/components/editorial/ScorePosition.tsx",
    ],
    routes: ["/country/[slug]/civica-data"],
    equivalent: "Score card plus quarter-by-quarter country history table",
    provenance: "Visible quarterly version and methodology/source-input disclosure",
    missingness: "Incomplete inputs and unavailable quarters are named; no estimate is interpolated or presented as no change",
    keyboard: "The score card and native tables are the complete non-pointer equivalent",
    dataAccess: "permitted-download",
    dataAccessPath: "/api/v1/index/{country_slug}/history",
  },
  {
    id: "pca-eigenvalue",
    title: "PCA eigenvalue scree figure",
    components: ["src/app/(reader)/civica-index/methodology/pca-appendix/page.tsx"],
    routes: ["/civica-index/methodology/pca-appendix"],
    equivalent: "Principal-component eigenvalue and cumulative-variance table",
    provenance: "Archived PCA input artifact and methodology version",
    missingness: "No data yields no chart or unsupported conclusion",
    keyboard: "No chart-only interaction; the data table is native document content",
    dataAccess: "permitted-download",
    dataAccessPath: "PCA figure CSV download",
  },
  {
    id: "pulse-backtest-trajectories",
    title: "Archived Pulse backtest trajectories",
    components: ["src/app/(reader)/civica-index/methodology/pulse/backtest/page.tsx"],
    routes: ["/civica-index/methodology/pulse/backtest"],
    equivalent: "The figure's own day-offset and dimensional-delta table, one for each case",
    provenance: "Archived run timestamp and backtest case metadata",
    missingness: "No run remains visibly unrun rather than a neutral trajectory",
    keyboard: "No chart-only interaction; trajectory rows are native document content",
    dataAccess: "rights-withheld",
    dataAccessPath: "/licensing#rights-manifest",
  },
] as const;

/**
 * Visual surfaces intentionally outside the research-visualization contract.
 * Their accessibility is still guarded by their own module contracts.
 */
export const NON_RESEARCH_VISUAL_SURFACES = [
  {
    components: [
      "src/components/factbook/CountryMap.tsx",
      "src/components/factbook/MapExplorerModal.tsx",
    ],
    reason:
      "Orientational basemap with OpenStreetMap/Protomaps attribution; it does not encode a Civica research variable.",
  },
  {
    components: ["src/components/factbook/FactbookGovOrgChart.tsx"],
    reason:
      "Semantic branch/office document structure, not a chart; cards already expose the complete facts in reading order.",
  },
  {
    components: ["src/components/ci/GovernmentTypesAccordionExplorer.tsx"],
    reason:
      "Legacy composite explorer retained for research history; its only route redirects and it is not a live reader surface.",
  },
  {
    components: [
      "src/components/compare/CompareCivicaIndex.tsx",
      "src/components/compare/CompareTimelineOverlay.tsx",
    ],
    reason:
      "Retained comparison-composite research code with no live import path; the public comparison surface uses source-native evidence instead.",
  },
  {
    components: [
      "src/components/factbook/FactbookOutcomes.tsx",
      "src/components/factbook/FactbookOutcomesGraph.tsx",
    ],
    reason:
      "Legacy peer-band implementation retained without a live import path; the current Civica Data surface does not render it.",
  },
  {
    components: [
      "src/components/MobileNav.tsx",
      "src/components/ThemeToggle.tsx",
    ],
    reason: "Interface or brand artwork, governed by the image and control semantics contract.",
  },
] as const;

export function visualizationContractErrors(
  entries: readonly ResearchVisualizationContract[] = RESEARCH_VISUALIZATION_CONTRACT,
): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const entry of entries) {
    if (!entry.id || ids.has(entry.id)) errors.push(`duplicate or empty id: ${entry.id}`);
    ids.add(entry.id);
    for (const [field, value] of Object.entries({
      title: entry.title,
      equivalent: entry.equivalent,
      provenance: entry.provenance,
      missingness: entry.missingness,
      keyboard: entry.keyboard,
      dataAccessPath: entry.dataAccessPath,
    })) {
      if (!value.trim()) errors.push(`${entry.id}: missing ${field}`);
    }
    if (entry.components.length === 0) errors.push(`${entry.id}: no component witness`);
    if (entry.routes.length === 0) errors.push(`${entry.id}: no route witness`);
  }
  return errors;
}
