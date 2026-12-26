import { Suspense } from "react";

import { Notice } from "@/components/editorial/Notice";
import { PageHeader } from "@/components/PageHeader";
import { getGovernanceChangeArchive } from "@/lib/governance-change/query";
import type { GovernanceChangeSeries } from "@/lib/governance-change/series";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import {
  GovernanceChangeDefaultWindow,
  GovernanceChangeExplorer,
} from "./GovernanceChangeExplorer";

/** The change explorer for one publisher series, served from the page cache. */
export async function GovernanceChangePage({
  series,
}: {
  series: GovernanceChangeSeries;
}) {
  const archive = await readOrCredentialFreeFallback(
    () => getGovernanceChangeArchive(series.sourceId, series.indicator),
    () => null,
  );

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Governance evidence", href: "/governance-evidence" },
          { label: "Governance change" },
        ]}
        title="Governance change"
        description={
          <>
            Choose a publisher&rsquo;s measure and two years to see how each
            country&rsquo;s score changed. Civica subtracts one published figure from the other, on the publisher&rsquo;s own scale.
          </>
        }
      />
      <div className="page">
        {archive ? (
          <Suspense
            fallback={
              <GovernanceChangeDefaultWindow series={series} archive={archive} />
            }
          >
            <GovernanceChangeExplorer series={series} archive={archive} />
          </Suspense>
        ) : (
          <Notice tone="warning">
            The figures are temporarily unavailable. This does not mean that
            nothing changed.
          </Notice>
        )}
      </div>
    </>
  );
}
