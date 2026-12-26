import type { Metadata } from "next";
import Link from "next/link";

import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { LinkRows } from "@/components/editorial/LinkRows";
import { PageHeader } from "@/components/PageHeader";
import "@/app/styles/routes/not-found.css";

export const metadata: Metadata = {
  title: "Page not found",
  description:
    "There is no page at this address. Search for a country, or go to one of the main pages.",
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
        title="Page not found"
        description="Nothing is at this address. The page may have moved, or the link may be wrong."
      >
        <CountrySearchCombobox placeholder="Find a country" ariaLabel="Find a country" />
      </PageHeader>
      <div className="page not-found">
        <h2>Main pages</h2>
        <LinkRows
          rows={[
            { href: "/country", title: "Countries", text: "Every country and territory, A to Z." },
            { href: "/atlas", title: "World map", text: "The regime type and income group of every country." },
            { href: "/elections", title: "Elections", text: "Results, turnout and upcoming dates." },
            { href: "/governance-evidence", title: "Governance evidence", text: "What established publishers measure, on their own scales." },
            { href: "/blog", title: "The Record", text: "Articles on governments and political systems." },
          ]}
        />
        <p>
          Should there be a page here? <Link href="/contact">Tell us</Link>
        </p>
      </div>
    </>
  );
}
