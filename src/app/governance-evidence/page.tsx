import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { Banner } from "@/components/editorial/Banner";
import { getGovernanceEvidenceCountries } from "@/lib/db/queries-governance-evidence";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import { pageHeroArt } from "@/lib/data/page-hero-art";

/* The flagship landing: canonical PageHero (owner mandate 2026-07-06 — every
   browse/landing surface shares the one hero shell) with the country search in
   the hero slot, followed by a how-to-read section and the full country index.
   There is deliberately NO default country; each country has its own page. */

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Governance Evidence Dashboard",
  description:
    "Compare established governance sources on their native scales, with provenance, vintage, uncertainty, and missingness preserved.",
  alternates: { canonical: "https://civicaatlas.org/governance-evidence" },
};

export default async function GovernanceEvidencePage() {
  const countries = await readOrCredentialFreeFallback(
    getGovernanceEvidenceCountries,
    () => [],
  );
  return (
    <>
      {/* PageHero owns the required point-of-display non-documentary art disclosure. */}
      <PageHero
        eyebrow="Governance Evidence"
        titleId="governance-evidence-hero-title"
        title="What the established sources report."
        description={
          <>
            Published governance observations from V-Dem, Freedom House, the
            World Bank&rsquo;s WGI, and Transparency International — kept on
            their native scales, with source, vintage, published uncertainty,
            and reuse rights preserved. Civica does not average them, grade
            countries, or resolve their disagreement.
          </>
        }
        engraving={pageHeroArt("governance-evidence")}
        search={
          <CountrySearchCombobox
            directoryScope="sovereign"
            placeholder="Find a country…"
            ariaLabel="Choose a country"
            countryPathPrefix="/governance-evidence"
          />
        }
      />

      <div className="editorial-page editorial-page--full">
        <section className="editorial-section" aria-labelledby="ge-how">
          <div className="editorial-section-header">
            <span className="editorial-eyebrow">How to read it</span>
            <h2 id="ge-how">Five observations, no verdict.</h2>
            <p>
              Each country page shows the five current observations side by
              side, each on the scale its publisher defined, with the
              publisher&rsquo;s own uncertainty where one is published and an
              explicit absence where none is.
            </p>
          </div>
          <Banner variant="info">
            These sources overlap in constructs and upstream evidence.
            Agreement between rows is not independent corroboration, and Civica
            does not turn the rows into a country-quality verdict.
          </Banner>
        </section>

        <section className="editorial-section" aria-labelledby="ge-countries">
          <div className="editorial-section-header">
            <span className="editorial-eyebrow">Browse</span>
            <h2 id="ge-countries">
              {countries.length > 0
                ? `All ${countries.length} sovereign states.`
                : "Sovereign states."}
            </h2>
          </div>
          <CountryDirectory
            countries={countries}
            hrefPrefix="/governance-evidence"
          />
        </section>

        <nav className="editorial-footer-nav">
          <Link href="/licensing#reuse">Rights and reuse</Link>
          <Link href="/licensing#rights-manifest">Rights manifest</Link>
          <Link href="/civica-index/methodology">
            Index research methodology
          </Link>
        </nav>
      </div>
    </>
  );
}
