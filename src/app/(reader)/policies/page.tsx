import { formatPublicDate } from "@/lib/i18n/presentation";
import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import {
  disputeSla,
  reconciliation,
  pulse,
  peerGrouping,
  civicaIndex,
} from "@/lib/content/site-state";
import { PUBLICATION_POLICY_META } from "@/lib/policy/research-artifacts";
import { Notice } from "@/components/editorial/Notice";

export const metadata: Metadata = {
  title: "Policies — Corrections, Retractions, Versioning, Known Limitations",
  description:
    "Civica's single correction, retraction, versioning, and known-limitations policy, covering the Civica Index, Pulse, reconciliation, peer grouping, PCA appendix, and Civica Conditions.",
  alternates: { canonical: "https://civicaatlas.org/policies" },
};

const SECTIONS = [
  { id: "corrections", label: "Corrections" },
  { id: "retractions", label: "Retractions" },
  { id: "authority", label: "Authority and emergency action" },
  { id: "versioning", label: "Versioning" },
  { id: "known-limitations", label: "Known limitations" },
  { id: "data-api-corrections", label: "Data & API corrections" },
  { id: "notification", label: "Notification" },
  { id: "deferred", label: "Deferred boundaries" },
  { id: "cite", label: "Cite this page" },
];

export default function PoliciesPage() {
  const state = { disputeSla, reconciliation, pulse, peerGrouping, civicaIndex };

  return (
    <MethodologyLayout
      header={{
        title: "Research publication policies",
        breadcrumbs: [{ label: "Policies" }],
        description: "Corrections, retractions, versioning, and known limitations: one policy for all of Civica’s research outputs.",
      }}
      facts={[
        "Best-effort response times",
        <>Policy {PUBLICATION_POLICY_META.version}</>,
        <>Effective {formatPublicDate(PUBLICATION_POLICY_META.effectiveDate, "long")}</>,
        <>Reconciliation {reconciliation.version}</>,
        <>Pulse taxonomy {pulse.taxonomy.version}</>,
      ]}
      items={SECTIONS}
    >
      <Notice tone="warning">
          <strong>Pre-launch, single-maintainer project.</strong> The response
          targets on this page are best-effort, calendar-day targets for a
          single-maintainer research project, not a staffed service-level
          agreement. The public{" "}
          <Link href="/civica-index/corrections">corrections log</Link> is
          the current site-wide notification surface; artifact-specific
          release notes are additional channels only where they exist. See{" "}
          <Link href="#notification">Notification</Link> below.
        </Notice>

        <section className="editorial-section">
          <MarkdownContent
            file="content/policies.md"
            stats={null}
            state={state as unknown as Record<string, unknown>}
          />
        </section>

        <section className="editorial-section" id="cite">
          <CiteAccordion
          heading
            subject="Civica Atlas — Research publication policies"
            pageTitle="Research publication policies"
            url="https://civicaatlas.org/policies"
            dataVintage={PUBLICATION_POLICY_META.effectiveDate}
          />
        </section>

        <footer className="editorial-footer-nav">
          <Link href="/methodology">← Methodology hub</Link>
          <Link href="/civica-index/corrections">Corrections log →</Link>
          <Link href="/country/methodology/reconciliation/disputes">
            Reconciliation disputes log →
          </Link>
        </footer>
      </MethodologyLayout>
  );
}
