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
import "@/app/styles/routes/parties.css";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Political Parties — Ideology & Seats Worldwide",
  description:
    "Browse every governing and opposition party across the world's legislatures on one ideology compass — economic left–right against anti-pluralism, with seat shares and V-Party positions.",
  alternates: { canonical: "https://civicaatlas.org/parties" },
  openGraph: withOg({
    title: "Political Parties — Ideology & Seats Worldwide · Civica Atlas",
    description:
      "Every governing and opposition party across the world's legislatures on one ideology compass — economic left–right against anti-pluralism, with seat shares and V-Party positions.",
    url: "https://civicaatlas.org/parties",
  }),
};

export default async function PartiesPage() {
  const partyBrowserResult = await captureAtlasSurfaceQuery(
    async () =>
      buildPartyBrowserModel(
        await getPartiesForBrowser({ throwOnError: true }),
      ),
    // A failed read aborts the cached render instead of caching an
    // unavailable browser (PLT-033).
    { rethrow: isCachedRenderFailure },
  );
  const model = atlasSurfaceQueryValue(partyBrowserResult);
  const countryCount = model?.countries.length ?? 0;

  return (
    <>
      {/* Canonical full-bleed page hero (shared PageHero shell). */}
      <PageHero
        eyebrow="Political parties"
        titleId="parties-hero-title"
        title="Every party, on one ideology compass"
        description={
          <>
            The governing and opposition parties of{" "}
            {countryCount > 0 ? countryCount.toLocaleString() : "the world's"}{" "}
            legislatures, placed on an economic left–right axis against an
            anti-pluralism axis. Ideology positions come from the V-Party dataset
            (V-Dem); seat counts come from IPU Parline and Wikidata. Recorded
            ideology positions and seat counts retain their named source; where
            no position is recorded, the party is listed honestly rather than
            guessed.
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
