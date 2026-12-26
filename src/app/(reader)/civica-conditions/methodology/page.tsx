import type { Metadata } from "next";
import Link from "next/link";

import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { CURRENT_CONDITIONS_METHODOLOGY_VERSION } from "@/lib/conditions/contract";

export const metadata: Metadata = {
  title: "Civica Conditions Codebook and Replication",
  description:
    "Definitions, source-native inputs, versioned release rules, missingness, nonclaims, and reproduction commands for Civica Conditions.",
  alternates: {
    canonical: "https://civicaatlas.org/civica-conditions/methodology",
  },
};

const SECTIONS = [
  { id: "scope", label: "Scope" },
  { id: "inputs", label: "Dimensions and inputs" },
  { id: "transformations", label: "Transformations" },
  { id: "coverage", label: "Coverage and uncertainty" },
  { id: "reproduction", label: "Reproduction" },
  { id: "limits", label: "Corrections and limits" },
  { id: "cite", label: "Cite this page" },
];

export default function ConditionsMethodologyPage() {
  return (
    <MethodologyLayout
      header={{
        title: "Civica Conditions codebook",
        breadcrumbs: [{ label: "Civica Conditions", href: "/civica-conditions" }, { label: "Codebook" }],
        description: "What Civica Conditions measures, from which publishers, and the rules for calculating it.",
      }}
      facts={[<>Methodology <code>{CURRENT_CONDITIONS_METHODOLOGY_VERSION}</code></>, "Five measures from three publishers", <Link key="release" href="/civica-conditions">The current release</Link>]}
      items={SECTIONS}
    >
      <section className="editorial-section">
        <p className="document-lede">
          Civica Conditions records how people in a country are doing, as distinct from how it is governed: human
          development, peace and security, and the state of the economy. The three are kept apart, because adding them
          into one number would hide which of them is changing. They are published as dated releases that do not change
          once issued, and they produce no combined ranking.
        </p>
        <MarkdownContent file="content/methodology-conditions.md" />
      </section>

      <section id="cite" className="editorial-section">
        <CiteAccordion
          heading
          subject="Civica Atlas — Civica Conditions codebook"
          pageTitle="Civica Conditions codebook"
          url="https://civicaatlas.org/civica-conditions/methodology"
          dataVintage="Versioned Conditions release"
        />
      </section>

      <footer className="editorial-footer-nav">
        <Link href="/civica-conditions">← Civica Conditions</Link>
        <Link href="/civica-index/methodology">Civica Index methodology</Link>
      </footer>
    </MethodologyLayout>
  );
}
