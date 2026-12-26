import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getGovernanceEvidenceCountries } from "@/lib/db/queries-governance-evidence";
import { getRankingsMatrix } from "@/lib/db/queries-rankings";
import { DefaultRankings, RankingsMatrix } from "./RankingsMatrix";
import { withOg } from "@/lib/og";
import { PageHeader } from "@/components/PageHeader";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";
import { isCachedRenderFailure, readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import { Notice, EmptyState } from "@/components/editorial/Notice";
import { InfoNote } from "@/components/sources/InfoNote";
import "@/app/styles/routes/rankings.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Rankings — Population, Development & Reference Facts",
  description:
    "Sort countries across source-reported population, GDP, area, human development, life expectancy, literacy, and age measures, with source and freshness context.",
  alternates: { canonical: "https://civicaatlas.org/rankings" },
  openGraph: withOg({
    title: "Rankings — Population, Development & Reference Facts · Civica Atlas",
    description:
      "Sort countries across population, GDP, area, human development, life expectancy, literacy, and age measures.",
    url: "https://civicaatlas.org/rankings",
  }),
};

export default async function RankingsPage() {
  // A failed read aborts the cached render instead of caching an unavailable
  // table (PLT-033).
  const [rankingsResult, states] = await Promise.all([
    captureAtlasSurfaceQuery(getRankingsMatrix, {
      rethrow: isCachedRenderFailure,
    }),
    readOrCredentialFreeFallback(getGovernanceEvidenceCountries, () => []),
  ]);
  const rows = atlasSurfaceQueryValue(rankingsResult) ?? [];
  const continents = Object.fromEntries(states.map(({ slug, continent }) => [slug, continent]));

  return (
    <>
      <PageHeader
        titleId="rankings-hero-title"
        title={
          <>
            Rankings{" "}
            <InfoNote label="About these rankings">
              <p>
                A country&rsquo;s own page can show a newer figure. Each column
                here uses one publisher where possible so countries stay
                comparable, whereas country pages{" "}
                <Link href="/country/methodology/reconciliation#how-civica-chooses">
                  reconcile figures across all publishers
                </Link>
                .
              </p>
              <p>
                The dot beside each figure shows its publisher and when Civica read
                it. Reuse terms belong to each publisher; see{" "}
                <Link href="/licensing#reuse">Licensing</Link> and the{" "}
                <Link href="/methodology/approach#reader-pages">
                  provenance coverage audit
                </Link>
                .
              </p>
            </InfoNote>
          </>
        }
        description={
          <>
            Compare{" "}
            {rows.length > 0
              ? `${rows.length} sovereign states`
              : "available sovereign states"}{" "}
            across eight reference measures. These figures show size and
            demographics, not how well a country is governed; for governance,
            see{" "}
            <Link href="/governance-evidence">what other publishers measure</Link>.
          </>
        }
      />

      <div className="page">
        {rankingsResult.status === "unavailable" ? (
          <Notice tone="warning">
            Ranking data is temporarily unavailable. Civica is not treating
            this as evidence that no source-reported reference measures exist.
          </Notice>
        ) : rows.length > 0 ? (
          <>
            {/* PROVENANCE_COVERAGE: rankings.metric-cell */}
            <Suspense fallback={<DefaultRankings rows={rows} continents={continents} />}>
              <RankingsMatrix rows={rows} continents={continents} />
            </Suspense>
          </>
        ) : (
          <EmptyState title="No source-reported ranking rows are currently compiled.">
            <p>This is a coverage state, not a claim that the underlying measures do not exist.</p>
          </EmptyState>
        )}
      </div>
    </>
  );
}
