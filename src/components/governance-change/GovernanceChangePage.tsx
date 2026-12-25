import Link from "next/link";
import { Suspense } from "react";

import { Banner } from "@/components/editorial/Banner";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { SectionHeader } from "@/components/editorial/SectionHeader";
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
    <EditorialPage
      width="full"
      breadcrumbs={
        <ol className="editorial-breadcrumbs-list">
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>
            <Link href="/governance-evidence">Governance Evidence</Link>
          </li>
          <li aria-current="page">Governance change</li>
        </ol>
      }
      title="Governance change"
      meta="Source-native longitudinal evidence · no Civica score"
    >
      <section className="editorial-section">
        <SectionHeader
          eyebrow="Longitudinal explorer"
          title="What changed on a declared publisher series?"
          dek="Choose one external indicator and exact start and end years. Civica reports the publisher-native difference and adjacent-year endpoint sensitivity; it does not combine indicators or assign country grades."
        />

        <Banner variant="info">
          “Increase” and “decrease” refer only to the selected publisher scale
          and its documented orientation. Historical observations come from
          one captured release, so publishers may revise earlier estimates.
          Observation-level uncertainty is shown only when retained; this
          archive currently carries point estimates, not confidence
          intervals.
        </Banner>

        {archive ? (
          <Suspense
            fallback={
              <GovernanceChangeDefaultWindow series={series} archive={archive} />
            }
          >
            <GovernanceChangeExplorer series={series} archive={archive} />
          </Suspense>
        ) : (
          <Banner variant="warn">
            The longitudinal source archive is temporarily unavailable. This
            outage is not a no-change or no-coverage result.
          </Banner>
        )}
      </section>
    </EditorialPage>
  );
}
