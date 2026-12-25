import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { PageHeader } from "@/components/PageHeader";
import { factTitle } from "@/lib/factbook/reconcile/fact-format";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { FACTBOOK_RECONCILIATION_META, getCanonicalFactsForJurisdictions } from "@/lib/factbook/reconcile/api";
import {
  getPublicDisputeFeed,
  getPublicDisputeFilterDistributions,
  type DisputeFilterDistributions,
} from "@/lib/db/queries-data-disputes";
import { reconciliation } from "@/lib/content/site-state";
import { DisputesFilterClient } from "./DisputesFilterClient";
import { logWords, pairWords, type CanonicalFacts } from "./words";
import {
  DISPUTES_PAGE_SIZE,
  parsePublicDisputesPageQuery,
  publicDisputesPageOffset,
  publicDisputesSearch,
  requireBoundedPublicDisputePage,
} from "./query";
import { reportDegradedRead } from "@/lib/platform/degraded-read";
import { Note } from "@/components/editorial/Notice";
import "@/app/styles/routes/disputes.css";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Data Disputes Log — Reconciliation Conflicts (Beta)",
  description:
    "A public, read-only log of conflicts the resolver flagged across the CIA Factbook, Wikidata, and named statistical agencies — open, resolved, and auto-resolved disputes with source attribution.",
  alternates: {
    canonical:
      "https://civicaatlas.org/country/methodology/reconciliation/disputes",
  },
};

export default async function PublicDisputesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parsePublicDisputesPageQuery(await searchParams);
  let groups: Awaited<ReturnType<typeof getPublicDisputeFeed>>["groups"] = [];
  let totalMatching = 0;
  let totalGroups = 0;
  let totalAll = 0;
  let facts: CanonicalFacts = {};
  let feedLoaded = false;
  let distributions: DisputeFilterDistributions = {
    sourcePairs: [],
    factKeys: [],
  };

  try {
    const [feed, distributionRows] = await Promise.all([
      getPublicDisputeFeed({
        statusBucket: query.status,
        disputeKind: query.kind,
        factKey: query.factKey,
        severityBucket: query.severity,
        factGroup: query.group,
        sourcePair: query.sourcePair,
        ageBucket: query.age,
        sort: query.sort,
        limit: DISPUTES_PAGE_SIZE,
        offset: publicDisputesPageOffset(query),
      }),
      getPublicDisputeFilterDistributions({ topN: 8 }),
    ]);
    groups = [...requireBoundedPublicDisputePage(feed.groups)];
    totalMatching = feed.totalMatching;
    totalGroups = feed.totalGroups;
    totalAll = feed.totalAll;
    distributions = distributionRows;
    // What the site shows now for each fact in dispute on this page.
    facts = await getCanonicalFactsForJurisdictions(
      [...new Set(groups.map(({ country }) => country.id))],
      [...new Set(groups.map(({ factKey }) => factKey))],
    );
    feedLoaded = true;
  } catch {
    // Keep the public methodology page renderable during DB outages.
    await reportDegradedRead("country/methodology/reconciliation/disputes");
  }

  const lastPage = Math.max(1, Math.ceil(totalGroups / DISPUTES_PAGE_SIZE));
  if (feedLoaded && query.page > lastPage) {
    redirect(
      `/country/methodology/reconciliation/disputes${publicDisputesSearch({
        ...query,
        page: lastPage,
      })}`,
    );
  }

  const words = logWords(groups, facts);

  return (
    <>
      <PageHeader
        title="Data disputes"
        breadcrumbs={[
          { label: "Methodology", href: "/methodology" },
          { label: "Reconciliation", href: "/country/methodology/reconciliation" },
          { label: "Disputes" },
        ]}
        description={
          <>
            Every conflict between sources that Civica’s resolver has flagged. Open ones wait for a reviewer, and the
            others say how they ended.
          </>
        }
      />
      <EditorialPage width="full">
      <Note>
        {reconciliation.status === "beta" ? "Beta. " : null}
        An auto-resolved dispute was closed automatically, because with its current rules and records the resolver no
        longer raises it. Reviewers are not named. The rules, the list of sources and the limits may change in a later
        version of the method (now {reconciliation.version}). See{" "}
        <Link href="/country/methodology/reconciliation#how-civica-chooses">how Civica chooses between sources</Link>.
      </Note>

      <DisputesFilterClient
        groups={groups}
        distributions={distributions}
        totalAll={totalAll}
        totalMatching={totalMatching}
        totalGroups={totalGroups}
        query={query}
        words={words.disputes}
        shown={words.shown}
        pairNames={Object.fromEntries(distributions.sourcePairs.map(({ value }) => [value, pairWords(value)]))}
        factNames={Object.fromEntries(distributions.factKeys.map(({ value }) => [value, factTitle(value)]))}
      />

      <section
        id="cite"
        className="editorial-section"
      >
        <CiteAccordion
          heading
          subject={FACTBOOK_RECONCILIATION_META.vintage}
          pageTitle="Data disputes log"
          url="https://civicaatlas.org/country/methodology/reconciliation/disputes"
          dataVintage={reconciliation.firstVintageCutDate}
        />
      </section>

      <footer
        className="editorial-footer-nav"
      >
        <Link href="/country/methodology/reconciliation">
          ← Back to reconciliation methodology
        </Link>
        <Link href="/methodology">Methodology hub →</Link>
      </footer>
    </EditorialPage>
    </>
  );
}
