"use client";

import { startTransition, useOptimistic } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PulseEventDetailCard } from "@/components/pulse/PulseEventDetailCard";
import {
  PULSE_DIMENSIONS,
} from "@/lib/pulse/v2/types";
import {
  DIMENSION_LABELS,
  SEVERITY_TIER_LABELS,
} from "@/lib/pulse/v2/labels";
import type { PulseV2ChangelogRow } from "@/lib/db/queries-pulse-v2";
import {
  pulseChangelogSearch,
  type PulseChangelogPageQuery,
} from "./query";
import { Button } from "@/components/editorial/Button";
import { EmptyState } from "@/components/editorial/Notice";
import { Select, Filters, Checkbox } from "@/components/editorial/Field";
import { Pagination } from "@/components/editorial/Pagination";

interface Country {
  slug: string;
  name: string;
}

interface Props {
  events: PulseV2ChangelogRow[];
  countries: Country[];
  query: PulseChangelogPageQuery;
  hasMore: boolean;
}

export function PulseChangelogFilterClient({
  events,
  countries,
  query,
  hasMore,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  // The controls hold what was just chosen while the server fetches its events.
  const [chosen, setChosen] = useOptimistic(query);

  function navigate(next: Partial<PulseChangelogPageQuery>) {
    const nextQuery: PulseChangelogPageQuery = {
      ...chosen,
      ...next,
      page: next.page ?? 1,
    };
    startTransition(() => {
      setChosen(nextQuery);
      router.push(`${pathname}${pulseChangelogSearch(nextQuery)}`);
    });
  }

  return (
    <>
      <Filters label="Filter events">
        <Select
          label="Country"
          value={chosen.country ?? ""}
          options={[{ value: "", label: "All countries" }, ...countries.map(({ slug, name }) => ({ value: slug, label: name }))]}
          onValueChange={(country) => navigate({ country: country || undefined })}
        />
        <Select
          label="Dimension"
          value={chosen.dimension ?? ""}
          options={[{ value: "", label: "All dimensions" }, ...PULSE_DIMENSIONS.map((id) => ({ value: id, label: DIMENSION_LABELS[id] }))]}
          onValueChange={(dimension) => navigate({ dimension: (dimension || undefined) as (typeof PULSE_DIMENSIONS)[number] | undefined })}
        />
        <Select
          label="Severity"
          value={chosen.severity ?? ""}
          options={[{ value: "", label: "Any severity" }, ...Object.entries(SEVERITY_TIER_LABELS).map(([value, label]) => ({ value, label }))]}
          onValueChange={(severity) => navigate({ severity: severity || undefined })}
        />
        <Checkbox
          label="Show review outcomes"
          checked={chosen.showReview}
          onChange={(event) => navigate({ showReview: event.target.checked })}
        />
      </Filters>

      <div className="editorial-results-header-block">
        <h2 className="editorial-results-title">
          {events.length === 0 && query.page === 1
            ? "No events match these filters"
            : `${events.length} event${events.length === 1 ? "" : "s"} on this page`}
        </h2>
        <p className="editorial-results-dek">
          {query.showReview
            ? "Including active review candidates, rejected rows, and retained pre-contract legacy-quarantine rows. Quarantined rows are not human review decisions; none of these rows affects API-only experimental deltas."
            : "Published events only. Tick “Show review outcomes” to include active review, rejection, and legacy-quarantine outcomes."}
        </p>
      </div>

      {events.length === 0 && query.page === 1 ? (
        <EmptyState
          title="No events match these filters."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
              navigate({
                country: undefined,
                dimension: undefined,
                severity: undefined,
                showReview: false,
              });
            }}
            >
              Clear all filters
            </Button>
          }
        />
      ) : (
        <div style={{ marginBottom: "var(--s-6)" }}>
          {events.map((event) => (
            <PulseEventDetailCard key={event.id} event={event} />
          ))}
        </div>
      )}

      <Pagination page={query.page} hasNext={hasMore} onPage={(page) => navigate({ page })} />
    </>
  );
}
