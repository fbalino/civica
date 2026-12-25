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
  title: "Political Parties — Ideology & Seats Worldwide",
  description:
    "Browse the parties recorded in the world's legislatures: seats, seat shares, and, where V-Party has coded them, positions on economic left–right and anti-pluralism.",
  alternates: { canonical: "https://civicaatlas.org/parties" },
  openGraph: withOg({
    title: "Political Parties — Ideology & Seats Worldwide · Civica Atlas",
    description:
      "The parties recorded in the world's legislatures: seats, seat shares, and, where V-Party has coded them, positions on economic left–right and anti-pluralism.",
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
        title="Parties with seats, and where experts placed them"
        description={
          <>
            The parties in{" "}
            {facets?.chambers
              ? `${facets.chambers} chambers of ${model?.countries.length} countries`
              : "the world's legislatures"}
            , with the seats they hold. <span className="nowrap">V-Party&rsquo;s</span> experts placed{" "}
            {facets?.placedParties ? `${formatPublicNumber(facets.placedParties)} of them` : "some of them"} on two scales between 2010 and 2019. A
            party may have moved since.
          </>
        }
      />
      <div className="page politics">
        {partyBrowserResult.status === "unavailable" ? (
          <Notice tone="warning">
            <p>Party records are temporarily unavailable. This does not mean that no parties or seats are on record.</p>
          </Notice>
        ) : model && model.parties.length > 0 ? (
          <>
            <section className="politics-section politics-section--figure">
              <PartyPositions parties={parties} />
            </section>
            <section id="seats" className="politics-section">
              <SectionHeader
                title="Parties on record, by seats"
                dek={`Seats come from IPU Parline or Wikidata for ${model.facets.chambers - model.facets.chambersWithoutSource} chambers. For the other ${model.facets.chambersWithoutSource} the record names no source, and the row says so.`}
              />
              <PartyExplorer model={model} />
            </section>
          </>
        ) : (
          <EmptyState title="No party is on record.">
            <p>That says something about the record, not about the world&rsquo;s legislatures.</p>
          </EmptyState>
        )}
      </div>
    </>
  );
}
