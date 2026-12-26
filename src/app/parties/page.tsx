import type { Metadata } from "next";
import { withOg } from "@/lib/og";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { PageHeader } from "@/components/PageHeader";
import { getPartiesForBrowser } from "@/lib/db/queries-parties";
import { buildPartyBrowserModel } from "@/lib/parties/browser-model";
import { PartyExplorer } from "@/components/parties/PartyExplorer";
import { PartyPositions } from "@/components/parties/PartyPositions";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";

import { isCachedRenderFailure } from "@/lib/platform/cached-render";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { Notice, EmptyState } from "@/components/editorial/Notice";
import "@/app/styles/routes/politics.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Political parties: seats and positions",
  description:
    "Parties in the world’s legislatures: seats, share of the chamber and, where V-Party rated them, positions on economic policy and anti-pluralism.",
  alternates: { canonical: "https://civicaatlas.org/parties" },
  openGraph: withOg({
    title: "Political parties: seats and positions · Civica Atlas",
    description:
      "Parties in the world’s legislatures: seats, share of the chamber and, where V-Party rated them, positions on economic policy and anti-pluralism.",
    url: "https://civicaatlas.org/parties",
  }),
};

export default async function PartiesPage() {
  const partyBrowserResult = await captureAtlasSurfaceQuery(
    async () => {
      const data = await getPartiesForBrowser();
      return { model: buildPartyBrowserModel(data), parties: data.parties };
    },
    // A failed read aborts the cached render instead of caching an
    // unavailable browser (PLT-033).
    { rethrow: isCachedRenderFailure },
  );
  const { model, parties = [] } = atlasSurfaceQueryValue(partyBrowserResult) ?? {};
  const facets = model?.facets;

  return (
    <>
      <PageHeader
        titleId="parties-hero-title"
        title="Political parties"
        description={
          <>
            Seats held by parties in{" "}
            {facets?.chambers
              ? `${facets.chambers} chambers of ${model?.countries.length} countries`
              : "the world's legislatures"}
            . <span className="nowrap">V-Party</span>, the V-Dem Institute&rsquo;s expert survey of political parties, rated{" "}
            {facets?.placedParties ? `${formatPublicNumber(facets.placedParties)} of them` : "some of them"} between 2010 and 2019 on economic
            policy and on anti-pluralism, and some may have moved since.
          </>
        }
      />
      <div className="page politics">
        {partyBrowserResult.status === "unavailable" ? (
          <Notice tone="warning">
            <p>Party data is temporarily unavailable. This does not mean that there are no parties.</p>
          </Notice>
        ) : model && model.parties.length > 0 ? (
          <>
            <section className="politics-section politics-section--figure">
              <PartyPositions parties={parties} />
            </section>
            <section id="seats" className="politics-section">
              <SectionHeader
                title="Parties by seats"
                dek="Seats come from IPU Parline, the Inter-Parliamentary Union’s database of parliaments, or from Wikidata, as each row says. Where Civica has no result for a newer election, the chamber name says which election the seats date from."
              />
              <PartyExplorer model={model} />
            </section>
          </>
        ) : (
          <EmptyState title="No party data to show">
            <p>This is a gap in Civica&rsquo;s data.</p>
          </EmptyState>
        )}
      </div>
    </>
  );
}
