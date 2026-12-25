import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { getGovernanceEvidenceCountries } from "@/lib/db/queries-governance-evidence";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import { PageSection } from "@/components/editorial/PageSection";
import { WorldCurves } from "@/components/governance-evidence/WorldCurves";
import { GOVERNANCE_EVIDENCE_YEAR, governanceEvidenceRights } from "@/lib/ci/governance-evidence";
import { getGovernanceEvidenceWorld } from "@/lib/db/queries-governance-evidence-world";
import { getAllSources } from "@/lib/db/queries-sources";
import { packValues } from "@/lib/governance-evidence/packed";
import { EVIDENCE_MEASURES, type EvidenceValue } from "@/lib/governance-evidence/measures";
import "@/app/styles/routes/governance-evidence.css";

/* The evidence dashboard: the world on each measure, then every country. */

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Governance Evidence Dashboard",
  description:
    "Compare established governance sources on their native scales, with provenance, vintage, uncertainty, and missingness preserved.",
  alternates: { canonical: "https://civicaatlas.org/governance-evidence" },
};

const SOURCES = [...new Set(EVIDENCE_MEASURES.map(({ id }) => id.split(":")[0]))];

export default async function GovernanceEvidencePage() {
  const [countries, world, sources] = await Promise.all([
    readOrCredentialFreeFallback(getGovernanceEvidenceCountries, () => []),
    readOrCredentialFreeFallback(getGovernanceEvidenceWorld, () => ({}) as Record<string, EvidenceValue[]>),
    readOrCredentialFreeFallback(getAllSources, () => []),
  ]);
  const readAt = new Map(sources.map(({ id, lastSyncAt }) => [id, lastSyncAt?.toISOString() ?? null]));
  return (
    <>
      <PageHeader
        titleId="governance-evidence-hero-title"
        title="What the established sources report"
        description={
          <>
            Four publishers measure how every country is governed. Each keeps
            its own scale here, with the interval it publishes. Civica does not
            average them, grade countries, or resolve their disagreement.
          </>
        }
      >
        <CountrySearchCombobox
          directoryScope="sovereign"
          placeholder="Find a country"
          ariaLabel="Choose a country"
          countryPathPrefix="/governance-evidence"
        />
      </PageHeader>

      <div className="page evidence-figures">
        <WorldCurves
          world={Object.fromEntries(Object.entries(world).map(([id, values]) => [id, packValues(values)]))}
          states={countries.length}
          year={GOVERNANCE_EVIDENCE_YEAR}
          readAt={Object.fromEntries(SOURCES.map((id) => [id, readAt.get(id) ?? null]))}
          // A list of all of a publisher's figures is a bulk copy: only where its terms allow one.
          listed={SOURCES.filter((id) => governanceEvidenceRights(id).exportPermission === "allowed")}
        />

        <PageSection
          id="countries"
          title="Countries"
          lead={
            <p>
              Open a country for its five figures. The sources share constructs
              and some of the same raw evidence, so agreement between them is
              not independent confirmation.
            </p>
          }
        >
          <CountryDirectory countries={countries} hrefPrefix="/governance-evidence" />
        </PageSection>

        <nav className="editorial-footer-nav" aria-label="Where to go next">
          <Link href="/governance-change">Change over time</Link>
          <Link href="/compare">Compare countries</Link>
          <Link href="/licensing#reuse">Rights and reuse</Link>
          <Link href="/licensing#rights-manifest">Rights manifest</Link>
          <Link href="/civica-index/methodology">Index research methodology</Link>
        </nav>
      </div>
    </>
  );
}
