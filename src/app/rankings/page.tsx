import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getRankingsMatrix } from "@/lib/db/queries-rankings";
import { DefaultRankings, RankingsMatrix } from "./RankingsMatrix";
import { withOg } from "@/lib/og";
import { PageHeader } from "@/components/PageHeader";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";
import { isCachedRenderFailure } from "@/lib/platform/cached-render";
import { Note, Notice, EmptyState } from "@/components/editorial/Notice";
import "@/app/styles/routes/rankings.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Country Rankings — Population, Development & Reference Facts",
  description:
    "Sort countries across source-reported population, GDP, area, human development, life expectancy, literacy, and age measures, with source and freshness context.",
  alternates: { canonical: "https://civicaatlas.org/rankings" },
  openGraph: withOg({
    title: "Country Rankings — Population, Development & Reference Facts · Civica Atlas",
    description:
      "Sort countries across population, GDP, area, human development, life expectancy, literacy, and age measures.",
    url: "https://civicaatlas.org/rankings",
  }),
};

export default async function RankingsPage() {
  // A failed read aborts the cached render instead of caching an unavailable
  // table (PLT-033).
  const rankingsResult = await captureAtlasSurfaceQuery(getRankingsMatrix, {
    rethrow: isCachedRenderFailure,
  });
  const rows = atlasSurfaceQueryValue(rankingsResult) ?? [];

  return (
    <>
      <PageHeader
        titleId="rankings-hero-title"
        title="Every country, one measure at a time"
        description={
          <>
            {rows.length > 0
              ? `${rows.length} jurisdictions`
              : "Available jurisdictions"}{" "}
            in the order of eight figures. The order says how much there is of
            something, never how well a country is run. For that, see what{" "}
            <Link href="/governance-evidence">other publishers measure</Link>.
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
            {/* Before the figures: a reader who has seen a country's page would take them for mistakes. */}
            <Note>
              <p>
                A country’s own page can show another, often newer, figure. Here
                each column keeps to one publisher where it can, so that its
                order compares like with like. There, Civica{" "}
                <Link href="/country/methodology/reconciliation#how-civica-chooses">
                  chooses among all publishers
                </Link>
                .
              </p>
            </Note>
            <Suspense fallback={<DefaultRankings rows={rows} />}>
              <RankingsMatrix rows={rows} />
            </Suspense>
          </>
        ) : (
          <EmptyState title="No source-reported ranking rows are currently compiled.">
            <p>This is a coverage state, not a claim that the underlying measures do not exist.</p>
          </EmptyState>
        )}
        {/* PROVENANCE_COVERAGE: rankings.metric-cell */}
        <Note>
          <p>
            The mark beside a figure says where it is from and when Civica read
            it.
          </p>
          <p>
            Reuse terms belong to each publisher: see{" "}
            <Link href="/licensing#reuse">Licensing</Link>. The{" "}
            <Link href="/methodology/approach#reader-pages">
              provenance coverage audit
            </Link>{" "}
            compares this table with shorter ones that cannot say as much.
          </p>
        </Note>
      </div>
    </>
  );
}
