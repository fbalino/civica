import type { Metadata } from "next";
import Link from "next/link";
import { withOg } from "@/lib/og";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { PageHero } from "@/components/PageHero";
import { getPartiesForBrowser } from "@/lib/db/queries-parties";
import { buildPartyBrowserModel } from "@/lib/parties/browser-model";
import { PartyExplorer } from "@/components/parties/PartyExplorer";
import { Banner } from "@/components/editorial/Banner";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";

import { isCachedRenderFailure } from "@/lib/platform/cached-render";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import "@/app/styles/routes/parties.css";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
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
    async () => buildPartyBrowserModel(await getPartiesForBrowser()),
    // A failed read aborts the cached render instead of caching an
    // unavailable browser (PLT-033).
    { rethrow: isCachedRenderFailure },
  );
  const model = atlasSurfaceQueryValue(partyBrowserResult);
  const facets = model?.facets;

  return (
    <>
      {/* Canonical full-bleed page hero (shared PageHero shell). */}
      <PageHero
        eyebrow="Political parties"
        titleId="parties-hero-title"
        title={
          facets?.distinctPartiesWithPosition
            ? `Where ${formatPublicNumber(facets.distinctPartiesWithPosition)} parties sit on two V-Party measures`
            : "Where parties sit on two V-Party measures"
        }
        description={
          <>
            Parties seated in{" "}
            {facets?.chambers
              ? `${facets.chambers} chambers of ${model?.countries.length} countries`
              : "the world's legislatures"}
            , with those V-Party (V-Dem) has coded placed on an economic
            left–right axis against an anti-pluralism axis. Seat counts come
            from IPU Parline and Wikidata. A party without a recorded position
            is listed without one.
          </>
        }
      />

      <EditorialPage width="full">
      {partyBrowserResult.status === "unavailable" ? (
        <Banner variant="warn">
          Party data is temporarily unavailable. Civica is not treating this
          as evidence that no parties, seats, or ideology records exist.
        </Banner>
      ) : model && model.parties.length > 0 ? (
        <PartyExplorer model={model} />
      ) : (
        <p className="editorial-empty">
          No source-backed party records are currently compiled. This is a
          coverage state, not a claim that no parties or legislatures exist.
        </p>
      )}

      <p className="parties-source-footnote">
        <strong>Sources.</strong> Ideology positions: V-Party v2 (V-Dem
        Institute, CC-BY-SA), which codes multiparty competition through 2019 —
        parties formed or renamed since, and parties in single-party
        legislatures, carry no position and are never plotted. Seat counts: IPU
        Parline and Wikidata. The vertical axis measures{" "}
        <em>anti-pluralism</em> — a commitment-to-democratic-norms index — not
        the political-compass meme&rsquo;s authoritarian–libertarian axis.{" "}
        <Link href="/civica-index/methodology">Read the methodology.</Link>
      </p>
      </EditorialPage>
    </>
  );
}
