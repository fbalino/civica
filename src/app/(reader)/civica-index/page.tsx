import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/editorial/Button";
import { LinkRows } from "@/components/editorial/LinkRows";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { INDEX_DISPOSITION } from "@/lib/ci/index-disposition";
import { Note } from "@/components/editorial/Notice";

export const metadata: Metadata = {
  title: "Civica Index Research Status",
  // PUBLIC_CLAIM: metadata.index-disposition
  description:
    "The source-native Governance Evidence Dashboard is Civica's selected public comparison product. The composite remains versioned research and is not a recommended country ranking.",
  alternates: { canonical: "https://civicaatlas.org/civica-index" },
  robots: { index: true, follow: true },
};

const sections = [
  { id: "disposition", label: "Disposition" },
  { id: "composite", label: "Composite research" },
  { id: "evidence", label: "Evidence" },
  { id: "reconsideration", label: "Reconsideration" },
  { id: "policies", label: "Policies" },
];

export default function CivicaIndexStatusPage() {
  return (
    <MethodologyLayout
      header={{
        title: "Civica Index research status",
        breadcrumbs: [{ label: "Civica Index" }],
        description: (
          <>
            Civica tested the Index against simpler alternatives. None earned a recommendation, so Civica publishes the
            established sources side by side instead. One narrow use is still open: whether a summary score saves
            experienced readers time. No readers have taken that test yet.
          </>
        ),
      }}
      facts={["Internal testing finished", "No version recommended", "Outside review not done yet"]}
      items={sections}
    >
      {/* PUBLIC_CLAIM: index.public-disposition */}
      <p className="document-lede">{INDEX_DISPOSITION.publicSummary}</p>

      <section id="disposition" className="editorial-section">
        <h2>Current public disposition</h2>
        <p>{INDEX_DISPOSITION.publicProduct.claim}</p>
        <Note>
          The dashboard reports established sources separately. Agreement
          between rows is not independent corroboration, and Civica does not
          turn the rows into a country-quality verdict.
        </Note>
        <Button href={INDEX_DISPOSITION.publicProduct.route}>
          Open the Governance Evidence Dashboard
        </Button>
      </section>

      <section id="composite" className="editorial-section">
        <h2>Composite research</h2>
        <p>{INDEX_DISPOSITION.k1Composite.preservation}</p>
        <p>
          The current formula fails the original-information test and its
          league-table presentation fails the misuse audit. Its narrower
          derivative utility remains unresolved because the qualified-reader
          experiment has no human responses.
        </p>
      </section>

      <section id="evidence" className="editorial-section">
        <h2>Evidence record</h2>
        <LinkRows
          rows={[
            { href: "/civica-index/methodology#disposition", title: "Methodology and disposition", text: "What the Index measured, how, and why it is not a recommended ranking." },
            { href: "/civica-index/replication", title: "Replication and external-review status", text: "What the frozen packet contains, and what still needs an independent reader." },
            { href: "/civica-index/corrections", title: "Corrections and disputes", text: "Report a problem, and read what was reported before." },
          ]}
        />
      </section>

      <section id="reconsideration" className="editorial-section">
        <h2>What would justify reconsideration</h2>
        <p>
          These are the recorded conditions, in the wording fixed before
          testing. &ldquo;K1&rdquo; is the current composite score, a
          &ldquo;gate&rdquo; is a test it has to pass, and the misuse gate
          checks that its presentation does not invite reading it as a league
          table.
        </p>
        <ul>
          {INDEX_DISPOSITION.reconsiderationCriteria.map((criterion) => (
            <li key={criterion}>{criterion}</li>
          ))}
        </ul>
      </section>

      <section id="policies" className="editorial-section">
        <h2>Publication policies</h2>
        <p>
          The research record follows Civica&apos;s policies for{" "}
          <Link href="/policies#corrections">corrections</Link>,{" "}
          <Link href="/policies#retractions">retractions</Link>,{" "}
          <Link href="/policies#versioning">versioning</Link>, and{" "}
          <Link href="/policies#known-limitations">known limitations</Link>.
        </p>
      </section>
    </MethodologyLayout>
  );
}
