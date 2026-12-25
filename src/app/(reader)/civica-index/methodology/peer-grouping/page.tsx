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
    "How the research-beta Civica Index defines comparison sets: World Bank region × income for material indicators, V-Dem Regimes of the World for governance, and BR/CGV as an alternate regime lens.",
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
  { id: "minimum-n", label: "Minimum-n rule" },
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
        description: "Why countries are compared the way they are.",
      }}
      facts={[
        <>Methodology {peerGrouping.version}</>,
        <>Version date {peerGrouping.adoptedOn}</>,
        reviewStatusLabel,
      ]}
      items={SECTIONS}
    >
      <Notice tone="warning">
          <strong>{reviewStatusLabel}.</strong>{" "}
          This methodology page is published in {peerGrouping.version} form
          before external comparative-politics review. Material revisions, if
          any, will ship as the next methodology version with a documented
          changelog at the bottom of this page. The underlying classifications
          (World Bank region, World Bank income group, V-Dem Regimes of the
          World, Bjørnskov-Rode / CGV) are externally-attested standards
          published by their respective institutions; Civica is citing them,
          not asserting a novel composite.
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
