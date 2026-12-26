import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { peerGrouping, civicaIndex } from "@/lib/content/site-state";
import { Notice } from "@/components/editorial/Notice";

const REVIEW_STATUS_LABEL: Record<"pending" | "in-review" | "complete", string> = {
  pending: "Pending external review",
  "in-review": "External review in progress",
  complete: "Externally reviewed",
};

export const metadata: Metadata = {
  title: "Peer Grouping — How Countries Are Compared",
  description:
    "How Civica Atlas defines comparison sets: World Bank region × income for material indicators, V-Dem Regimes of the World for governance, and BR/CGV as an alternate regime lens.",
  alternates: {
    canonical:
      "https://civicaatlas.org/civica-index/methodology/peer-grouping",
  },
};

const SECTIONS = [
  { id: "problem", label: "The problem" },
  { id: "principle", label: "Peer-set principle" },
  { id: "material-outcomes", label: "Material outcomes" },
  { id: "governance-outcomes", label: "Governance outcomes" },
  { id: "alternate-regime-lens", label: "BR / CGV lens" },
  { id: "constitutional-form", label: "Constitutional form" },
  { id: "minimum-n", label: "Minimum group size" },
  { id: "coverage-limitations", label: "Coverage limitations" },
  { id: "reference-vintage", label: "Reference vintage" },
  { id: "limitations", label: "Limitations" },
  { id: "versioning", label: "Versioning" },
  { id: "references", label: "References" },
  { id: "cite", label: "Cite this page" },
];

export default function PeerGroupingMethodologyPage() {
  const reviewStatusLabel =
    REVIEW_STATUS_LABEL[peerGrouping.externalReviewStatus] ??
    "Pending external review";

  const state = { peerGrouping, civicaIndex };

  return (
    <MethodologyLayout
      header={{
        title: "Peer grouping in Civica",
        breadcrumbs: [{ label: "Civica Index", href: "/civica-index" }, { label: "Methodology", href: "/civica-index/methodology" }, { label: "Peer grouping" }],
        description: "Which countries are compared with one another, and why.",
      }}
      facts={[
        <>Methodology {peerGrouping.version}</>,
        <>Version date {peerGrouping.adoptedOn}</>,
        reviewStatusLabel,
      ]}
      items={SECTIONS}
    >
      <p className="document-lede">
          A figure means little until we know what it is being compared with. Civica therefore fixes its comparison
          groups in advance: for living standards and health, countries in the same World Bank region and income group;
          for government, countries with the same kind of political regime. The method is in its first version and has
          not yet been reviewed by specialists in comparative politics.
        </p>

        <Notice tone="warning">
          <strong>{reviewStatusLabel}.</strong>{" "}
          This is version {peerGrouping.version}, published before review by outside specialists. Substantial changes
          would be issued as a new version, with a change log at the bottom of this page. The classifications
          themselves (World Bank region and income group, V-Dem Regimes of the World, Bjørnskov-Rode / CGV) are
          published by their own institutions; Civica cites them and builds no new composite from them.
        </Notice>

        {/* Markdown body — content/methodology-peer-grouping.md is the
            prose source of truth for sections 1–14. Footnotes via GFM
            (remark-gfm). Per content-templating audit v1.0 §3.6 +
            v1.1 amendment §6.A. */}
        <section className="editorial-section">
          <MarkdownContent
            file="content/methodology-peer-grouping.md"
            stats={null}
            state={state as unknown as Record<string, unknown>}
          fold={{ keep: 2, open: ["references"] }}
          />
        </section>

        <section className="editorial-section" id="cite">
          <CiteAccordion
          heading
            subject="Civica Atlas Methodology — Peer grouping"
            pageTitle="Peer grouping"
            url="https://civicaatlas.org/civica-index/methodology/peer-grouping"
            dataVintage={peerGrouping.adoptedAt}
          />
        </section>

        <footer className="editorial-footer-nav">
          <Link href="/civica-index/methodology">
            ← Civica Index methodology
          </Link>
          <Link href="/civica-index/methodology/pulse">
            Pulse methodology →
          </Link>
        </footer>
      </MethodologyLayout>
  );
}
