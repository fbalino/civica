import type {
  ConstitutionSearchErrorResponse,
  ConstitutionSearchResponse,
} from "@/lib/constitution/search-contract";
import { Button } from "@/components/editorial/Button";
import { Notice } from "@/components/editorial/Notice";
import { ConstitutionPassageCard } from "./ConstitutionPassageCard";

/** The search works, and could not use what it was given. */
const ASKED_WRONG: ReadonlySet<ConstitutionSearchErrorResponse["error"]> = new Set(["invalid_request", "query_not_searchable", "jurisdiction_not_covered", "cursor_stale"]);

interface ConstitutionSearchResultsProps {
  response?: ConstitutionSearchResponse | null;
  error?: ConstitutionSearchErrorResponse | null;
}

export function ConstitutionSearchResults({
  response = null,
  error = null,
}: ConstitutionSearchResultsProps) {
  if (error) {
    return (
      <Notice tone="danger" live="alert">
          {ASKED_WRONG.has(error.error) ? null : <strong>Constitution search is unavailable. </strong>}
          {error.message}
        </Notice>
    );
  }

  if (!response) return null;

  const nextHref = (() => {
    if (!response.pagination.hasMore || !response.pagination.nextCursor) {
      return null;
    }
    const params = new URLSearchParams({ q: response.query.raw });
    for (const jurisdiction of response.filters.jurisdictions) {
      params.append("jurisdiction", jurisdiction);
    }
    for (const topic of response.filters.topics) params.append("topic", topic);
    params.set("cursor", response.pagination.nextCursor);
    return `/constitution/search?${params.toString()}`;
  })();

  if (response.state === "no_results") {
    return (
      <section className="constitution-search-results" aria-labelledby="constitution-search-results-title">
        <div className="constitution-search-results__summary" role="status" aria-live="polite">
          <h2 id="constitution-search-results-title">No passages found</h2>
          <p>
            No passage matches “{response.query.raw}”. Try fewer or broader words,
            or remove a filter.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="constitution-search-results" aria-labelledby="constitution-search-results-title">
      <div className="constitution-search-results__summary" role="status" aria-live="polite">
        <h2 id="constitution-search-results-title">
          Passages matching “{response.query.raw}”
        </h2>
        <p>
          {response.data.length} passage{response.data.length === 1 ? "" : "s"}, the closest match first
          {response.pagination.hasMore ? ", and more on the next page" : ""}. The
          English is the Constitute Project&rsquo;s: the original language and
          translation status are not verified.
        </p>
      </div>

      <div className="constitution-search-results__list">
        {response.data.map((result) => (
          <ConstitutionPassageCard key={result.passageId} result={result} />
        ))}
      </div>

      {nextHref ? (
        <nav className="actions" aria-label="Constitution search results">
          <Button variant="secondary" arrow href={nextHref} rel="next">
            Next results
          </Button>
        </nav>
      ) : null}
    </section>
  );
}
