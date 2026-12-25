import type { Metadata } from "next";
import Link from "next/link";

import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { LinkRows } from "@/components/editorial/LinkRows";
import { PageHeader } from "@/components/PageHeader";
import "@/app/styles/routes/not-found.css";

export const metadata: Metadata = {
  title: "Page Not Found — 404",
  description:
    "This address isn't in the Civica atlas. Search for a country or head to the world map, elections, governance evidence, or The Record.",
  robots: { index: false, follow: false },
};

// The root not-found boundary is serialized into the RSC payload of every
// page (Next passes it to the root layout router as the 404 fallback), so it
// must stay small: the country search reads the shared jurisdiction
// directory on first use instead of carrying a country list.
export default function NotFound() {
  return (
    <>
      <PageHeader
        title="This page is off the map"
        description="Nothing is at this address. The page may have moved, or the link may be mistyped."
      >
        <CountrySearchCombobox placeholder="Find a country" ariaLabel="Find a country" />
      </PageHeader>
      <div className="page not-found">
        <h2>Where to go from here</h2>
        <LinkRows
          rows={[
            { href: "/country", title: "Countries", text: "Every country and territory, A to Z." },
            { href: "/atlas", title: "World map", text: "Regimes and income groups, country by country." },
            { href: "/elections", title: "Elections", text: "Results, turnout, and the votes ahead." },
            { href: "/governance-evidence", title: "Governance evidence", text: "What established publishers measure, on their own scales." },
            { href: "/blog", title: "The Record", text: "Essays on government and the data behind it." },
          ]}
        />
        <p>
          Should this page exist? <Link href="/contact">Tell us</Link>
        </p>
      </div>
    </>
  );
}
