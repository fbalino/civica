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
        title="What changed between two years"
        description={
          <>
            Choose one publisher&rsquo;s measure and two years. Civica reports
            the publisher-native difference and its
            adjacent-year endpoint sensitivity: how far the change moves when
            either year shifts by one.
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
            The longitudinal source archive is temporarily unavailable. This
            outage is not a no-change or no-coverage result.
          </Notice>
        )}
      </div>
    </>
  );
}
