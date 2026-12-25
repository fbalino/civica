import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { ConstitutionSearchForm } from "@/components/constitution/ConstitutionSearchForm";
import { ConstitutionSearchResults } from "@/components/constitution/ConstitutionSearchResults";
import { getTopicTaxonomy } from "@/lib/constitute/topics";
import {
  ConstitutionSearchQueryError,
  searchConstitutionPassages,
} from "@/lib/db/queries-constitution-search";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution";
import {
  CONSTITUTION_SEARCH_DEFAULT_LIMIT,
  CONSTITUTION_SEARCH_SCHEMA_VERSION,
  type ConstitutionSearchErrorResponse,
  type ConstitutionSearchInput,
  type ConstitutionSearchResponse,
} from "@/lib/constitution/search-contract";
import { shapeConstitutionSearchError } from "@/lib/constitution/search-error-response";
import { withOg } from "@/lib/og";
import { checkRequestRateLimit } from "@/lib/api/rate-limit-request";
import { getRequestRateLimitPolicy } from "@/lib/api/rate-limit-runtime-policy";
import "@/app/styles/routes/constitution.css";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Search constitutional text",
  description:
    "Search passage-level constitutional text across Civica Atlas, with stable links, source attribution, and language context.",
  robots: { index: false, follow: true },
  openGraph: withOg({
    title: "Search constitutional text · Civica Atlas",
    description:
      "Search national constitutions passage by passage with source attribution.",
    url: "https://civicaatlas.org/constitution/search",
  }),
};

const RATE_LIMIT_POLICY = getRequestRateLimitPolicy("constitution-search");

type SearchParams = Record<string, string | string[] | undefined>;

function values(value: string | string[] | undefined): string[] {
  const source = Array.isArray(value) ? value : value ? [value] : [];
  return source.map((item) => item.trim()).filter(Boolean);
}

export default async function ConstitutionSearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const query = values(params.q)[0] ?? "";
  const jurisdictions = values(params.jurisdiction);
  const topics = values(params.topic);
  const cursor = values(params.cursor)[0] ?? null;

  const input: ConstitutionSearchInput = {
    query,
    jurisdictions,
    topics,
    language: "en",
    limit: CONSTITUTION_SEARCH_DEFAULT_LIMIT,
    cursor,
  };

  const catalogPromise = getIndexedConstitutionCountries({ throwOnError: true })
    .then((countries) => ({ available: true as const, countries }))
    .catch(() => ({ available: false as const, countries: [] }));
  let response: ConstitutionSearchResponse | null = null;
  let error: ConstitutionSearchErrorResponse | null = null;

  if (query) {
    const requestHeaders = await headers();
    const request = new Request("https://civicaatlas.org/constitution/search", {
      headers: requestHeaders,
    });
    try {
      const rateLimit = await checkRequestRateLimit(request, RATE_LIMIT_POLICY);
      if (rateLimit.status !== "allowed") {
        error = {
          schemaVersion: CONSTITUTION_SEARCH_SCHEMA_VERSION,
          error:
            rateLimit.status === "limited"
              ? "rate_limited"
              : "data_unavailable",
          code:
            rateLimit.status === "limited"
              ? "RATE_LIMITED"
              : "RATE_LIMIT_UNAVAILABLE",
          message:
            rateLimit.status === "limited"
              ? "Rate limit exceeded. Try again shortly."
              : "Request protection is temporarily unavailable.",
        };
      } else {
        response = await searchConstitutionPassages(input);
      }
    } catch (caught) {
      const known =
        caught instanceof ConstitutionSearchQueryError ? caught : null;
      error = shapeConstitutionSearchError(
        known?.code ?? "data_unavailable",
        known?.details,
      ).body;
    }
  }

  const catalog = await catalogPromise;
  const countries = catalog.countries;
  const jurisdictionOptions = [...countries]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((country) => ({ value: country.slug, label: country.name }));
  const taxonomy = getTopicTaxonomy();
  const topicOptions = Array.from(
    new Map(
      taxonomy.leaves.map((topic) => [
        topic.key,
        { value: topic.key, label: topic.label },
      ]),
    ).values(),
  ).sort((a, b) => a.label.localeCompare(b.label));

  return (
    <EditorialPage width="reference">
      <header className="constitution-search-page-header">
        <nav className="editorial-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/constitution">Constitutions</Link>
          <span aria-hidden>›</span>
          <span>Search</span>
        </nav>
        <div className="constitution-page-eyebrow">Constitution research</div>
        <h1 className="editorial-page-title">Search constitutional text</h1>
        <p className="editorial-page-subtitle">
          Find provisions across the indexed constitutional corpus, then open
          the exact passage or cite its source trail.
        </p>
        <ConstitutionSearchForm
          defaultQuery={query}
          defaultJurisdiction={jurisdictions[0] ?? ""}
          defaultTopic={topics[0] ?? ""}
          jurisdictionOptions={jurisdictionOptions}
          topicOptions={topicOptions}
          filterCatalogAvailable={catalog.available}
        />
      </header>

      <ConstitutionSearchResults response={response} error={error} />
    </EditorialPage>
  );
}
