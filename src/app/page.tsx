import type { Metadata } from "next";
import { HomeGrid } from "@/components/home/HomeGrid";
import { withOg } from "@/lib/og";
import "@/app/styles/routes/home.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  // The root layout's `title.template` does not apply to the page of its own
  // segment (Next.js documented behavior), so the homepage sets the full
  // brand-led title absolutely — matching the layout's `title.default`.
  title: { absolute: "Civica Atlas — How Every Country Is Governed" },
  // PUBLIC_CLAIM: home.reference-scope
  description:
    "Civica Atlas is an independent, open reference on how every country is governed, with profiles covering institutions, constitutions, elections, and the published source behind each figure.",
  alternates: { canonical: "https://civicaatlas.org" },
  openGraph: withOg({
    title: "Civica Atlas — A world atlas of government.",
    description:
      "An independent, open reference on how every country is governed, with profiles covering institutions, constitutions, elections, and the published source behind each figure.",
    url: "https://civicaatlas.org",
    type: "website",
  }),
};

export default function LandingPage() {
  return <HomeGrid />;
}
