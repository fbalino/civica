import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { ScorePosition } from "@/components/editorial/ScorePosition";
import { getCIMethodology } from "@/lib/db/queries-index";
import { humanizeSectionLabel } from "@/lib/data/humanize-label";
import { civicaIndex, disputeSla, pulse } from "@/lib/content/site-state";
import { INDEX_DISPOSITION } from "@/lib/ci/index-disposition";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Notice } from "@/components/editorial/Notice";
import { Table } from "@/components/editorial/DataTable";

import { StatPair, StatPairs } from "@/components/country/StatPair";
import { WeightsBar } from "@/components/charts/distribution";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Civica Index Research Methodology and Disposition",
  description:
    "The source-native Governance Evidence Dashboard is Civica's selected public comparison product. The composite remains versioned research and is not a recommended country ranking.",
  alternates: { canonical: "https://civicaatlas.org/civica-index/methodology" },
};

/** Sections keep their opening paragraph; the tables and the way to cite stay open. */
const FOLD = { keep: 1, open: ["normalization", "citation"] } as const;

const SECTIONS = [
  { id: "disposition", num: 0, label: "Current disposition" },
  { id: "scale", num: 1, label: "Scale" },
  { id: "dimensions", num: 2, label: "Dimensions" },
  { id: "normalization", num: 3, label: "Normalization" },
  { id: "weights", num: 4, label: "Weights" },
  { id: "uncertainty", num: 5, label: "Input ranges" },
  { id: "presentation", num: 6, label: "Presentation policy" },
  { id: "missing", num: 7, label: "Missing data" },
  { id: "conditions", num: 8, label: "Conditions" },
  { id: "gov-type", num: 9, label: "Government type" },
  { id: "pulse", num: 10, label: "Civica Pulse" },
  { id: "vintages", num: 11, label: "Vintages" },
  { id: "limitations", num: 12, label: "Limitations" },
  { id: "citation", num: 13, label: "Citation" },
  { id: "versioning", num: 14, label: "Versioning" },
];

interface DimensionRow {
  label: string;
  weight: number;
  primary: string;
  secondary: string;
}

/**
 * Per-dimension presentation metadata (visualization color + source
 * attribution). Adopted weights are read from
 * `state.civicaIndex.dimensions` to keep the methodology page in sync
 * with the running scorer (`src/lib/ci/dimensions-v2.ts`). The PCA
 * appendix at /civica-index/methodology/pca-appendix is the canonical
 * derivation record.
 */
const DIMENSION_PRESENTATION: Record<
  string,
  Pick<DimensionRow, "primary" | "secondary">
> = {
  democratic_quality: {
    primary: "V-Dem Liberal Democracy Index",
    secondary: "V-Dem Electoral Democracy Index",
  },
  rule_of_law: {
    primary: "World Bank WGI Rule of Law",
    secondary: "V-Dem Rule of Law",
  },
  freedom_rights: {
    primary: "Freedom House (PR + CL combined)",
    secondary: "RSF Press Freedom Index",
  },
  corruption_control: {
    primary: "Transparency International CPI",
    secondary: "World Bank WGI Control of Corruption",
  },
};

const DIMENSIONS: DimensionRow[] = civicaIndex.dimensions.map((d) => ({
  label: d.label,
  weight: Math.round(d.weight * 100),
  ...DIMENSION_PRESENTATION[d.id],
}));

const byWeight = [...DIMENSIONS].sort((a, b) => b.weight - a.weight);
const heaviest = byWeight[0];
const lightest = byWeight[byWeight.length - 1];

export default async function MethodologyPage() {
  let methodology: Awaited<ReturnType<typeof getCIMethodology>> | null = null;
  try {
    methodology = await getCIMethodology();
  } catch (error) {
    // A failed read aborts the cached render (PLT-033); without a configured
    // database the page keeps its checked fallback revision.
    rethrowDatabaseFailure(error);
  }

  const lastRevision = methodology?.publishedAt
    ? formatPublicDate(methodology.publishedAt, "month")
    : civicaIndex.lastRevision;
  const pc1VariancePct = (civicaIndex.pca.pc1VarianceExplained * 100).toFixed(
    1,
  );
  const [corrLow, corrHigh] = civicaIndex.pca.correlationRange;
  const sidebarItems = SECTIONS.map((s) => ({
    id: s.id,
    label: humanizeSectionLabel(s.label),
  }));

  // Pre-computed helpers for the markdown body. Per Phase 5 §3.2.
  // Keys must match the validator's per-file allowlist in
  // scripts/validate-content-templates.ts.
  const ctx = {
    lastRevision,
    pc1VariancePct,
    corrLow,
    corrHigh,
  };

  const state = { civicaIndex, disputeSla, pulse };

  return (
    <MethodologyLayout
      header={{
        title: "The Civica Index methodology",
        breadcrumbs: [{ label: "Civica Index", href: "/civica-index" }, { label: "Methodology" }],
        description: INDEX_DISPOSITION.publicSummary,
      }}
      facts={["Beta — methodology in active development", lastRevision, "Independent review pending"]}
      items={sidebarItems}
    >
      <p className="document-lede">
        The Civica Index was an attempt to summarize the quality of a country&rsquo;s governing institutions in one
        number from 0 to 100, built from established measures of democracy, the rule of law, freedoms and rights, and
        the control of corruption. Civica built it to test whether such a summary adds anything to the measures it
        draws on, and did not find that it does. It is kept here, with its specification, so that the results can be
        checked and reproduced, and is not offered as a way to compare countries.
      </p>

      <Notice tone="warning">
        <strong>Research status.</strong> A comparison of alternative designs, fixed in advance, produced no winner.
        The composite failed the test for an original measurement, and its presentation as a league table failed the
        audit for misuse. Testing with qualified readers and external review have still to be done.
      </Notice>

      <section id="disposition" className="editorial-section">
        <h2>
          What to use instead
        </h2>
        <p>{INDEX_DISPOSITION.publicProduct.claim}</p>
        <p>
          The composite remains available for research on methods and for exact reproduction. It cannot be presented as
          an original measurement or as a recommended league table. Reconsidering that would require the planned test
          of whether readers find it useful, a presentation that passes the audit for misuse, and new checks of
          reliability, coverage, source rights and reproduction.
        </p>
        <p>
          <Link href={INDEX_DISPOSITION.publicProduct.route}>
            Open the Governance Evidence Dashboard
          </Link>
          {" · "}
          <Link href="/civica-index/replication">Review research evidence status</Link>
        </p>
      </section>

      {/* Section 1 — Scale (markdown body). Slice ends at the
          next markdown anchor (normalization), since Section 2
          isn't represented in markdown. */}
      <section className="editorial-section">
        <MarkdownContent
          file="content/methodology-civica-index.md"
          stats={null}
          state={state as unknown as Record<string, unknown>}
          ctx={ctx}
          slice={{ from: "scale", to: "normalization" }}
          fold={FOLD}
        />
      </section>

      {/* Section 2 — Dimensions (TSX: bespoke weights bar + dimensions table) */}
      <section id="dimensions" className="editorial-section">
        <h2>
          Section 2 · Dimensions
        </h2>
        <p>
          The CI measures{" "}
          <strong>governing institutions and practices</strong> — and
          only those. Material conditions like human development,
          security, and economic stability live on the separate{" "}
          <a href="#conditions">Civica Conditions</a> layer. The{" "}
          {civicaIndex.dimensionCount} governance dimensions:
        </p>

        <WeightsBar
          title={`${heaviest.label} weighs most in the archived formula, ${lightest.label.toLowerCase()} least`}
          description="Share of each dimension in the archived research-beta formula. The dimension table below states the same weights."
          source={
            <>
              <a href="/civica-index/methodology">Civica Index methodology and source-input record</a>,{" "}
              {civicaIndex.lastRevision}. <a href="#dimension-weights-table">Read every weight in the dimension table below</a>.
            </>
          }
          notes="Only adopted historical Beta components appear. A candidate or unavailable component is not silently assigned a zero weight."
          weights={DIMENSIONS.map((d) => ({ id: d.label, label: d.label, weight: d.weight }))}
        />

        <Table id="dimension-weights-table">
          <thead>
            <tr>
              <th>Dimension</th>
              <th className="num">Weight</th>
              <th>Primary source</th>
              <th>Candidate cross-check (not currently ingested)</th>
            </tr>
          </thead>
          <tbody>
            {DIMENSIONS.map((d) => (
              <tr key={d.label}>
                <td>{d.label}</td>
                <td className="num">{d.weight}%</td>
                <td>{d.primary}</td>
                <td>{d.secondary}</td>
              </tr>
            ))}
          </tbody>
          </Table>

        <p>
          <strong>The archived Beta weights are PCA-informed.</strong>{" "}
          They were calculated from a {civicaIndex.pca.panelSize}-country
          2023 cross-section, then rounded and adopted for the historical
          Beta formula. The derivation record and its limitations are at{" "}
          <Link href="/civica-index/methodology/pca-appendix">
            /civica-index/methodology/pca-appendix
          </Link>
          . The proposed fifth dimension, <em>Administrative Capacity</em>,
          was not included in that run or the later four-input temporal
          analysis. Civica has made no factor decision about it.
        </p>
      </section>

      {/* Sections 3-5 (markdown body): Normalization, Weights, input ranges */}
      <section className="editorial-section">
        <MarkdownContent
          file="content/methodology-civica-index.md"
          stats={null}
          state={state as unknown as Record<string, unknown>}
          ctx={ctx}
          slice={{ from: "normalization", to: "missing" }}
          fold={FOLD}
        />
      </section>

      {/* Section 6 — presentation policy. */}
      <section id="presentation" className="editorial-section">
        <h2>
          Section 6 · Presentation policy
        </h2>
        <p>
          Civica does not publish country letter grades or qualitative score
          labels. Those devices imply a validated categorical verdict that the
          current research-beta methodology cannot support. Country displays,
          APIs, and exports use the numeric estimate and its declared inputs
          without assigning a grade.
        </p>
        <ScorePosition
          value={72}
          label="Illustrative Civica Index estimate"
        />
        <p>
          Current surfaces show the numeric estimate on a neutral 0–100 line.
          Position communicates magnitude only; blue is not a good/bad scale.
          No composite uncertainty band is shown. Every display must identify
          the output as research beta and link back to the source dimensions
          and limitations on this page.
        </p>
      </section>

      {/* Sections 7-13 (markdown body): Missing, Conditions, Gov-type, Pulse, Vintages, Limitations, Citation */}
      <section className="editorial-section">
        <MarkdownContent
          file="content/methodology-civica-index.md"
          stats={null}
          state={state as unknown as Record<string, unknown>}
          ctx={ctx}
          slice={{ from: "missing" }}
          fold={FOLD}
        />
      </section>

      {/* Cite block — placed after the markdown's §13 Citation prose
          per the page's existing structure. The CiteAccordion needs
          to be a TSX component because it's interactive. */}
      <section className="editorial-section">
        <h3>13.4 · Generate a citation</h3>
        <CiteAccordion
          subject="Civica Atlas Methodology — Civica Index methodology (Beta)"
          pageTitle="Civica Index methodology"
          url="https://civicaatlas.org/civica-index/methodology"
          dataVintage={civicaIndex.lastRevisionIso}
        />
      </section>

      {/* Section 14 — Versioning (TSX: bespoke version strip). */}
      <section id="versioning" className="editorial-section">
        <h2>
          Section 14 · Versioning
        </h2>
        <StatPairs>
          <StatPair label="Status" value={civicaIndex.status === "beta" ? "Beta" : "Stable"} />
          <StatPair label="Last revision" value={lastRevision} />
          <StatPair label="Independent review" value="Pending" />
          <StatPair label="Update status" value="Archived (manual)" />
        </StatPairs>
        <p>
          The methodology is versioned: every change to weights,
          sources, or formulas creates a new methodology snapshot.
          Vintages — the actual published scores — are frozen against
          the methodology that produced them. Cited values resolve to
          the original score under its original methodology,
          regardless of how the methodology evolves afterward.
        </p>
      </section>
    </MethodologyLayout>
  );
}
