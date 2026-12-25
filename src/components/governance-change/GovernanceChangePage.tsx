import { Suspense } from "react";

import { EditorialPage } from "@/components/editorial/EditorialPage";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { getGovernanceChangeArchive } from "@/lib/governance-change/query";
import type { GovernanceChangeSeries } from "@/lib/governance-change/series";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import { Note, Notice } from "@/components/editorial/Notice";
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
    <EditorialPage
      width="full"
      breadcrumbs={[
        { label: "Governance Evidence", href: "/governance-evidence" },
        { label: "Governance change" },
      ]}
      title="Governance change"
      meta="Source-native longitudinal evidence · no Civica score"
    >
      <section className="editorial-section">
        <SectionHeader
          title="What changed on a declared publisher series?"
          dek="Choose one external indicator and exact start and end years. Civica reports the publisher-native difference and adjacent-year endpoint sensitivity; it does not combine indicators or assign country grades."
        />

        <Note>
          “Increase” and “decrease” refer only to the selected publisher scale
          and its documented orientation. Historical observations come from
          one captured release, so publishers may revise earlier estimates.
          Observation-level uncertainty is shown only when retained; this
          archive currently carries point estimates, not confidence
          intervals.
        </Note>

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
      </section>
    </EditorialPage>
  );
}
