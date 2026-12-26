import type { Metadata } from "next";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import { LinkRows } from "@/components/editorial/LinkRows";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { civicaIndex, pulse } from "@/lib/content/site-state";

export const metadata: Metadata = {
  title: "Methodology — How Civica Builds Its Data",
  description:
    "How Civica chooses figures, builds its research indexes, classifies events and groups countries, with what each method can and cannot show.",
  alternates: { canonical: "https://civicaatlas.org/methodology" },
};

interface MethodologyEntry {
  href: string;
  title: string;
  blurb: string;
  beta?: boolean;
}

interface MethodologySection {
  id: string;
  heading: string;
  intro: string;
  entries: MethodologyEntry[];
}

const SECTIONS: MethodologySection[] = [
  {
    id: "start-here",
    heading: "Start here",
    intro:
      "New to Civica’s data methods? Start with the plain-English overview. The pages below give each method in full.",
    entries: [
      {
        href: "/methodology/approach",
        title: "How we approach data",
        blurb:
          "Why Civica compares several publishers, how it chooses one figure, and what you see on a country page.",
      },
    ],
  },
  {
    id: "reconciliation",
    heading: "Reconciliation",
    intro:
      "Publishers often report different figures for the same country and measure. Reconciliation is the set of rules that chooses the one a page shows and records where the others differ.",
    entries: [
      {
        href: "/country/methodology/reconciliation",
        title: "Reconciliation method",
        blurb:
          "How Civica chooses among publishers, records disputes, keeps forecasts apart from measurements and preserves figures that cover a different scope.",
        beta: true,
      },
      {
        href: "/methodology/case-studies",
        title: "Case studies",
        blurb:
          "Frozen examples that can be reproduced, with the API requests, input records, decisions, source rights, limitations, tables and citations.",
      },
    ],
  },
  {
    id: "coverage",
    heading: "Coverage",
    intro:
      "Two generated reports show how far the evidence reaches: one for the sources behind each kind of fact, one for how recent and complete each subject is.",
    entries: [
      {
        href: "/methodology/provenance-coverage",
        title: "Fact provenance coverage",
        blurb:
          "Which facts are linked to a source, how many independent sources cover them, and where they are disputed or out of date.",
      },
      {
        href: "/methodology/source-coverage",
        title: "Source coverage by subject",
        blurb:
          "How recent and complete the data are in nine subjects, how many sovereign states they cover, and which gaps are known.",
      },
    ],
  },
  {
    id: "conditions",
    heading: "Civica Conditions",
    intro:
      "Indicators of material outcomes (human development, peace and security, and the economy) are kept apart from measures of government.",
    entries: [
      {
        href: "/civica-conditions/methodology",
        title: "Civica Conditions codebook",
        blurb:
          "Definitions, inputs in their publishers’ units, the rule that inputs must share a year, how missing values are recorded and how to reproduce the figures.",
      },
    ],
  },
  {
    id: "scoring",
    heading: "Civica Index",
    intro:
      "The Civica Index was an attempt to summarize several measures of government in one score. It is preserved as versioned research; comparisons on this site use the Governance Evidence dashboard, and Civica does not recommend ranking countries.",
    entries: [
      {
        href: "/civica-index/methodology",
        title: "Civica Index methodology",
        blurb:
          `The archived ${civicaIndex.dimensionCount}-dimension specification, the frozen comparison of alternative designs, its limitations and why it was not adopted.`,
        beta: true,
      },
      {
        href: "/civica-index/methodology/pca-appendix",
        title: "Principal component analysis appendix",
        blurb:
          "How the Index weights were derived from a principal component analysis of its indicators.",
        beta: true,
      },
      {
        href: "/civica-index/methodology/power-transfer-ledger",
        title: "Power and Transfer Ledger rulebook",
        blurb:
          "Coding rules, evidence requirements and validation tests for a prototype that records how long current executives have held office.",
        beta: true,
      },
    ],
  },
  {
    id: "pulse",
    heading: "Civica Pulse",
    intro:
      "The Pulse is an experimental log of governance events. Its estimated effects on individual dimensions are available only through the API, and it has no bulk download, combined score or ranking. Grouping and classifying new reports has been paused since December 13, 2026, so what you see is the last stored result, not a live measure of governance.",
    entries: [
      {
        href: "/civica-index/methodology/pulse",
        title: "Pulse methodology",
        blurb:
          "Which feeds it reads, what each AI model does, when a person reviews an event, how effects are weighted and fade over time, what is published and what is not yet known.",
        beta: true,
      },
      {
        href: "/civica-index/methodology/pulse/backtest",
        title: "Pulse backtest",
        blurb:
          `Results for ${pulse.backtest.cases.length} historical cases chosen by hand. The run predates the models now in use and is too small and selective to validate them.`,
        beta: true,
      },
    ],
  },
  {
    id: "peer-grouping",
    heading: "Peer grouping",
    intro:
      "Which countries are fair to compare depends on the question. Material outcomes are compared within World Bank region and income groups, and measures of government within V-Dem’s Regimes of the World, with Bjørnskov-Rode / CGV as an alternative. The constitutional form of government is recorded as description, not used to group countries.",
    entries: [
      {
        href: "/civica-index/methodology/peer-grouping",
        title: "Peer grouping method",
        blurb:
          "How comparison groups are defined, why the form of government is left out, and what happens when a group has fewer than eight cases.",
      },
    ],
  },
  {
    id: "policies",
    heading: "Policies",
    intro:
      "One policy on corrections, retractions, versions and known limitations applies to all the research above.",
    entries: [
      {
        href: "/policies",
        title: "Policies",
        blurb:
          "How errors are classed and how quickly they are answered, how a retraction differs from a correction, when a version number changes, what stays on record and who is notified.",
      },
    ],
  },
  // Entry-less sections (BETA meaning, Not yet published) and the
  // Get-in-touch / page-lead prose moved to content/methodology-overview.md
  // and rendered via <MarkdownContent slice> below. The five sections
  // above keep their inline intros because each owns a list of entry
  // cards (rich React: link + beta pill + blurb) that don't translate
  // cleanly to markdown. Per content-templating audit v1.0 §3.2.
];

const SIDEBAR_ITEMS: ReaderSidebarItem[] = [
  { id: "start-here", label: "Start here" },
  { id: "reconciliation", label: "Reconciliation" },
  { id: "coverage", label: "Coverage" },
  { id: "conditions", label: "Civica Conditions" },
  { id: "scoring", label: "Civica Index" },
  { id: "pulse", label: "Civica Pulse" },
  { id: "peer-grouping", label: "Peer grouping" },
  { id: "policies", label: "Policies" },
  { id: "beta-meaning", label: "What Beta means" },
  { id: "not-yet-published", label: "Not yet published" },
  { id: "cite", label: "Cite this page" },
];

export default function MethodologyHubPage() {
  return (
    <MethodologyLayout
      header={{
        title: "Methodology",
        // PUBLIC_CLAIM: methodology.decision-coverage
        description: (
          <>
            The methods behind Civica’s figures, research indexes and event log, with what each can and cannot show.
            Decisions that shape a research result or a reconciled figure are recorded in versioned documents kept
            with the code they describe.
          </>
        ),
      }}
      items={SIDEBAR_ITEMS}
    >
      {SECTIONS.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="editorial-section"
            aria-labelledby={`${section.id}-heading`}
          >
            <h2 id={`${section.id}-heading`}>{section.heading}</h2>
            <p>{section.intro}</p>
            <LinkRows
            label={section.heading}
            rows={section.entries.map(({ href, title, blurb, beta }) => ({ href, title, text: blurb, meta: beta ? "Beta" : undefined }))}
          />
        </section>
        ))}

        {/* "BETA meaning" + "Not yet published" prose-only sections —
            sourced from content/methodology-overview.md per
            content-templating audit v1.0 §3.2. The markdown's per-
            section anchors ({#beta-meaning}, {#not-yet-published}) are
            mirrored in SIDEBAR_ITEMS so the left rail keeps working. */}
        <section className="editorial-section">
          <MarkdownContent
            file="content/methodology-overview.md"
            stats={null}
            slice={{ from: "beta-meaning", to: "get-in-touch" }}
          />
        </section>

        {/* Get in touch prose — markdown source of truth. The TSX
            shell keeps the per-section <section> wrapper for layout
            consistency with the rest of the methodology hub. */}
        <section className="editorial-section">
          <MarkdownContent
            file="content/methodology-overview.md"
            stats={null}
            slice={{ from: "get-in-touch" }}
          />
        </section>

        <section
          id="cite"
          className="editorial-section"
        >
          <CiteAccordion
          heading
            subject="Civica Atlas Methodology — Methodology hub"
            pageTitle="Methodology hub"
            url="https://civicaatlas.org/methodology"
            dataVintage={civicaIndex.lastRevisionIso}
          />
        </section>
      </MethodologyLayout>
  );
}
