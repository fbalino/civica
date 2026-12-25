import type { Metadata } from "next";
import { getQualifiedElections } from "@/lib/db/queries-elections";
import ElectionsClient from "./ElectionsClient";
import { withOg } from "@/lib/og";
import { calendarDate } from "@/lib/elections/date-status";
import {
  buildElectionsPageModel,
  electionCoverage,
  electionCoverageByCountry,
} from "@/lib/elections/page-model";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import "@/app/styles/routes/elections.css";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Cross-national Election Records — Calendar & Results",
  description:
    "An audited multi-source collection of national election records: legislative contests from IPU Parline, uneven presidential records from Wikidata, turnout from International IDEA, and separately labelled term-length projections.",
  alternates: { canonical: "https://civicaatlas.org/elections" },
  openGraph: withOg({
    title: "Cross-national Election Records — Calendar & Results · Civica Atlas",
    description:
      "An audited multi-source collection of legislative contests, uneven presidential records, turnout, and separately labelled term-length projections.",
    url: "https://civicaatlas.org/elections",
  }),
};

export default async function ElectionsPage() {
  const today = calendarDate(new Date());
  const elections = await readOrCredentialFreeFallback(
    async () => buildElectionsPageModel(await getQualifiedElections(), today),
    () => null,
  );

  // The full-bleed engraving hero (with the country typeahead) lives inside
  // ElectionsClient so the hero search can drive the client-side filter.
  return (
    <ElectionsClient
      elections={elections}
      coverage={electionCoverage()}
      countryCoverage={electionCoverageByCountry(today)}
    />
  );
}
