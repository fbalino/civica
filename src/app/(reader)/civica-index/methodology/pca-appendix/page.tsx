import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { ScreeChart } from "@/components/charts/distribution";
import { civicaIndex } from "@/lib/content/site-state";
import pcaAnalysis from "@/lib/ci/pca-analysis.generated.json";
import { Table, DataTable } from "@/components/editorial/DataTable";

export const metadata: Metadata = {
  title: "Historical PCA Weight Record — Civica Index",
  description: `The limited ${civicaIndex.pca.panelSize}-country 2023 cross-section that informed the archived Civica Index Beta weights, with later temporal evidence and the unrun fifth-dimension test stated explicitly.`,
  alternates: {
    canonical: "https://civicaatlas.org/civica-index/methodology/pca-appendix",
  },
};

interface LoadingRow {
  dimension: string;
  label: string;
  pc1: number;
  pc2: number;
  pc3: number;
  pc4: number;
  /** Squared PC1 loading, normalized to sum to 1.00. */
  weightSuggested: number;
  /** What the spec proposed before the PCA. Historical record — the
   *  initial pre-PCA weights documented in the resolution archive.
   *  Frozen analysis output. */
  weightProvisional: number;
}

/** Adopted-weight lookup, derived from `state.civicaIndex.dimensions`
 *  so the appendix and the running scorer stay in sync. */
const ADOPTED_WEIGHT_BY_ID: Record<string, number> = Object.fromEntries(
  civicaIndex.dimensions.map((d) => [d.id, d.weight]),
);

/** Display-label lookup, same source as `ADOPTED_WEIGHT_BY_ID`. */
const LABEL_BY_ID: Record<string, string> = Object.fromEntries(
  civicaIndex.dimensions.map((d) => [d.id, d.label]),
);

/** Find a row in a generated-snapshot array by its `dimension` key, or
 *  throw — the snapshot and `civicaIndex.dimensions` are both derived
 *  from the same four-dimension governance core, so a miss here means
 *  the generated snapshot is stale (see `npm run generate:pca-analysis
 *  -- --check`), not a normal runtime condition to fall back from. */
function findByDimension<T extends { dimension: string }>(
  rows: readonly T[],
  dimension: string,
): T {
  const row = rows.find((r) => r.dimension === dimension);
  if (!row) {
    throw new Error(
      `pca-appendix: no row for dimension "${dimension}" in generated PCA snapshot`,
    );
  }
  return row;
}

const LOADINGS: LoadingRow[] = pcaAnalysis.dimensions.map((dimension) => {
  const pca = findByDimension(pcaAnalysis.loadingsPca, dimension);
  return {
    dimension,
    label: LABEL_BY_ID[dimension] ?? dimension,
    pc1: pca.pc1,
    pc2: pca.pc2,
    pc3: pca.pc3,
    pc4: pca.pc4,
    weightSuggested:
      pcaAnalysis.pcaSuggestedWeights[
        dimension as keyof typeof pcaAnalysis.pcaSuggestedWeights
      ],
    weightProvisional:
      pcaAnalysis.provisionalWeights[
        dimension as keyof typeof pcaAnalysis.provisionalWeights
      ],
  };
});

interface EigenRow {
  pc: string;
  eigenvalue: number;
  varExplained: number;
  cumulative: number;
}

const EIGENVALUES: EigenRow[] = pcaAnalysis.eigenvalues.map((e) => ({
  pc: e.component,
  eigenvalue: e.eigenvalue,
  varExplained: e.varianceExplained,
  cumulative: e.cumulative,
}));

/** The figure's own rows, for a reader who wants to work with them. */
const EIGENVALUE_CSV = `data:text/csv;charset=utf-8,${encodeURIComponent(
  ["principal_component,eigenvalue,cumulative_variance", ...EIGENVALUES.map((r) => `${r.pc},${r.eigenvalue},${r.cumulative}`)].join("\n"),
)}`;

interface CorrRow {
  dim: string;
  democratic_quality: number;
  rule_of_law: number;
  freedom_rights: number;
  corruption_control: number;
}

const CORRELATIONS: CorrRow[] = pcaAnalysis.dimensions.map((dimension) => {
  const row = findByDimension(pcaAnalysis.correlations, dimension);
  return {
    dim: LABEL_BY_ID[dimension] ?? dimension,
    democratic_quality: row.values.democratic_quality,
    rule_of_law: row.values.rule_of_law,
    freedom_rights: row.values.freedom_rights,
    corruption_control: row.values.corruption_control,
  };
});

const SECTIONS = [
  { id: "summary", label: "Headline finding" },
  { id: "data", label: "Data" },
  { id: "correlations", label: "Correlations" },
  { id: "eigenvalues", label: "Eigenvalues" },
  { id: "loadings", label: "Loadings" },
  { id: "five-dim", label: "Fifth dimension" },
  { id: "limitations", label: "Limitations" },
  { id: "reproduction", label: "Reproduction" },
  { id: "cite", label: "Cite this page" },
];

export default function PcaAppendixPage() {
  const { pca } = civicaIndex;
  const pc1VariancePct = (pca.pc1VarianceExplained * 100).toFixed(1);
  const [loadLow, loadHigh] = pca.pc1LoadingRange;
  const loadRange = (loadHigh - loadLow).toFixed(2);
  const [corrLow, corrHigh] = pca.correlationRange;

  // Pre-computed helpers for the markdown body. Per Phase 5 §3.2.
  // Keys must match the validator's per-file allowlist in
  // scripts/validate-content-templates.ts.
  const ctx = {
    pc1VariancePct,
    loadLow,
    loadHigh,
    loadRange,
    corrLow,
    corrHigh,
  };

  const state = { civicaIndex };

  return (
    <MethodologyLayout
      header={{
        title: "Historical PCA weight record",
        breadcrumbs: [{ label: "Civica Index", href: "/civica-index" }, { label: "Methodology", href: "/civica-index/methodology" }, { label: "PCA appendix" }],
        description: (
          <>
            The limited 2023 calculation behind the weights of the archived Civica Index, kept so that it can be checked.
          </>
        ),
      }}
      facts={[
        "Empirical weight derivation",
        <>Run: {pca.lastRunDate}</>,
        <span key="n">n = {pca.panelSize} countries</span>,
      ]}
      items={SECTIONS}
    >
      {/* ────────────────────────────────────────────────────── */}
        {/* Section 1 — Headline finding (TSX: prose + adopted-weights
            table reading from civicaIndex.dimensions) */}
        <p className="document-lede">
          Principal component analysis asks how much of the variation in several indicators can be captured by a single
          underlying combination of them. Civica ran it on one set of countries in one year to choose the weights of the
          Index. The result supports that arithmetic and nothing wider: it does not show that one factor of good
          government exists, or that the weights would hold in other years or for other countries.
        </p>
        <section id="summary" className="editorial-section">
          <h2>
            Section 1 · Headline finding
          </h2>
          <p>
            Within this {pca.panelSize}-country 2023 cross-section, the{" "}
            {civicaIndex.dimensionCount} inputs are highly correlated
            (range {corrLow} to {corrHigh}). The first principal component
            is dominant in this sample:{" "}
            <strong>
              PC1 explains {pc1VariancePct}% of the variance
            </strong>{" "}
            in the panel, and all {civicaIndex.dimensionCount}{" "}
            inputs load on it with similar magnitude ({loadLow} to{" "}
            {loadHigh}). Components 2 through{" "}
            {civicaIndex.dimensionCount} fall below the Kaiser threshold
            in this run. That result cannot establish the factor structure
            for countries outside the sample, other years, annual change,
            or an untested fifth indicator.
          </p>
          <p>
            The {civicaIndex.dimensionCount}-dimension breakout is an
            editorial transparency device. It shows which publisher input
            contributes to the archived formula. The PCA does not make the
            dimensions independent, and it does not turn their shared
            variation into an original Civica measurement.
          </p>
          <p>
            The historical recipe set weights proportional to the squared
            PC1 loadings, then rounded the result:
          </p>

          <Table>
            <thead>
              <tr>
                <th>Dimension</th>
                <th className="num">Provisional</th>
                <th className="num">PCA-suggested</th>
                <th className="num">Adopted</th>
              </tr>
            </thead>
            <tbody>
              {LOADINGS.map((r) => {
                const adopted = ADOPTED_WEIGHT_BY_ID[r.dimension] ?? 0;
                return (
                  <tr key={r.dimension}>
                    <td>{r.label}</td>
                    <td className="num">
                      {r.weightProvisional.toFixed(2)}
                    </td>
                    <td className="num">
                      {r.weightSuggested.toFixed(3)}
                    </td>
                    <td className="num">{adopted.toFixed(2)}</td>
                  </tr>
                );
              })}
              <tr>
                <td>
                  <strong>Sum</strong>
                </td>
                <td className="num">1.00</td>
                <td className="num">1.000</td>
                <td className="num">1.00</td>
              </tr>
            </tbody>
            </Table>

          <p>
            In that historical recipe, the biggest revision is corruption control (0.20 →{" "}
            {(ADOPTED_WEIGHT_BY_ID.corruption_control ?? 0).toFixed(2)},
            +20% relative). Democratic quality drops slightly (0.30 →{" "}
            {(ADOPTED_WEIGHT_BY_ID.democratic_quality ?? 0).toFixed(2)}
            ). The other two are essentially unchanged. Because the
            indicators are highly correlated in the derivation sample, the
            weight-only score change in that run is under one point. This is
            not a stability result for later releases or other specifications.
          </p>
        </section>

        {/* ────────────────────────────────────────────────────── */}
        {/* Section 2 — The panel (markdown body) */}
        <section className="editorial-section">
          <MarkdownContent
            file="content/methodology-pca-appendix.md"
            stats={null}
            state={state as unknown as Record<string, unknown>}
            ctx={ctx}
            slice={{ from: "data", to: "five-dim" }}
          />
        </section>

        {/* ────────────────────────────────────────────────────── */}
        {/* Section 3 — Correlation matrix (TSX: 4×4 table) */}
        <section id="correlations" className="editorial-section">
          <h2>
            Section 3 · Correlation matrix
          </h2>
          <p>
            Pearson correlations between the{" "}
            {civicaIndex.dimensionCount} normalized dimensions:
          </p>
          <Table>
            <thead>
              <tr>
                <th>Dimension</th>
                <th className="num">Demo. quality</th>
                <th className="num">Rule of law</th>
                <th className="num">Freedoms &amp; rights</th>
                <th className="num">Corruption ctrl</th>
              </tr>
            </thead>
            <tbody>
              {CORRELATIONS.map((r) => (
                <tr key={r.dim}>
                  <td>
                    <strong>{r.dim}</strong>
                  </td>
                  <td className="num">
                    {r.democratic_quality.toFixed(2)}
                  </td>
                  <td className="num">{r.rule_of_law.toFixed(2)}</td>
                  <td className="num">{r.freedom_rights.toFixed(2)}</td>
                  <td className="num">
                    {r.corruption_control.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            </Table>
          <p>
            Every off-diagonal correlation in this cross-section is above{" "}
            {corrLow}. Rule of law and corruption control correlate at{" "}
            {corrHigh} in these observations. This is evidence of overlap in
            the derivation sample, not proof that the constructs are identical.
            Section 6 records that the proposed fifth-dimension test was not run.
          </p>
        </section>

        {/* ────────────────────────────────────────────────────── */}
        {/* Section 4 — Eigenvalues + scree (TSX: table + inline-SVG chart) */}
        <section id="eigenvalues" className="editorial-section">
          <h2>
            Section 4 · Eigenvalues &amp; variance
          </h2>
          <p>
            PCA on the standardized panel (mean 0, variance 1 per
            dimension) yields these eigenvalues:
          </p>
          <DataTable
            caption="Eigenvalues of the four components"
            captionHidden
            rows={EIGENVALUES}
            rowKey={(r) => r.pc}
            columns={[
              { id: "component", label: "Component", cell: (r) => (<strong>{r.pc}</strong>) },
              { id: "eigenvalue", label: "Eigenvalue", numeric: true, cell: (r) => r.eigenvalue.toFixed(3) },
              { id: "var-explained", label: "Var. explained", numeric: true, cell: (r) => <>{(r.varExplained * 100).toFixed(1)}%</> },
              { id: "cumulative", label: "Cumulative", numeric: true, cell: (r) => <>{(r.cumulative * 100).toFixed(1)}%</> },
            ]}
          />
          <p>
            Applied to this cross-section, the Kaiser criterion (retain
            components with eigenvalue &gt; 1) selects only PC1. The scree
            plot describes the same sample result:
          </p>

          <ScreeChart
            title={`In this sample the first component carries ${pc1VariancePct}% of the variance`}
            description="Eigenvalue of each component beside the Kaiser threshold, and the variance added up."
            source={
              <>
                Archived PCA output, <a href="#reproduction">reproduced as described below</a>.{" "}
                <a href={EIGENVALUE_CSV} download="civica-pca-eigenvalues.csv">Download PCA figure CSV</a>.
              </>
            }
            notes="The figure is omitted when archived component rows are unavailable. It does not imply a retained component or a zero eigenvalue."
            components={EIGENVALUES.map((r) => ({ id: r.pc, eigenvalue: r.eigenvalue, share: r.varExplained }))}
          />
        </section>

        {/* ────────────────────────────────────────────────────── */}
        {/* Section 5 — PC loadings (TSX: 4×4 table) */}
        <section id="loadings" className="editorial-section">
          <h2>
            Section 5 · PC loadings
          </h2>
          <p>
            How much each dimension contributes to each principal
            component:
          </p>
          <DataTable
            caption="Loadings of each dimension on the four components"
            captionHidden
            rows={LOADINGS}
            rowKey={(r) => r.dimension}
            columns={[
              { id: "dimension", label: "Dimension", cell: (r) => r.label },
              { id: "pc1", label: "PC1", numeric: true, cell: (r) => r.pc1.toFixed(3) },
              { id: "pc2", label: "PC2", numeric: true, cell: (r) => r.pc2.toFixed(3) },
              { id: "pc3", label: "PC3", numeric: true, cell: (r) => r.pc3.toFixed(3) },
              { id: "pc4", label: "PC4", numeric: true, cell: (r) => r.pc4.toFixed(3) },
            ]}
          />
          <p>
            On PC1, as selected by the Kaiser rule for this sample, the{" "}
            {civicaIndex.dimensionCount} loadings are tightly clustered
            ({loadLow} to {loadHigh}, range {loadRange}). All{" "}
            {civicaIndex.dimensionCount} inputs contribute roughly equally
            to the first component. PC2 through PC
            {civicaIndex.dimensionCount} describe the remaining variance;
            this run does not justify calling them noise.
          </p>
          <p>
            Squaring the PC1 loadings and normalizing them to sum to
            1.00 gives the historical suggested weights in §1. Rounding
            to two decimal places, including a 0.01 adjustment so the
            displayed values sum to 1.00, produced the archived Beta weights.
          </p>
        </section>

        {/* ────────────────────────────────────────────────────── */}
        {/* Sections 6, 7, 8 — markdown body */}
        <section className="editorial-section">
          <MarkdownContent
            file="content/methodology-pca-appendix.md"
            stats={null}
            state={state as unknown as Record<string, unknown>}
            ctx={ctx}
            slice={{ from: "five-dim" }}
          />
        </section>

        {/* Cite */}
        <section id="cite" className="editorial-section">
          <CiteAccordion
          heading
            subject="Civica Atlas Methodology — PCA appendix"
            pageTitle="PCA appendix"
            url="https://civicaatlas.org/civica-index/methodology/pca-appendix"
            dataVintage={civicaIndex.lastRevisionIso}
          />
        </section>

        <nav
          className="editorial-footer-nav"
          aria-label="Methodology navigation"
        >
          <Link href="/civica-index/methodology">
            ← Civica Index methodology
          </Link>
          <Link href="/civica-index/methodology/peer-grouping">
            Peer-grouping methodology →
          </Link>
        </nav>
      </MethodologyLayout>
  );
}
