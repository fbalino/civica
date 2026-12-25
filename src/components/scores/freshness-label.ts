export interface ScoreFreshnessInput {
  freshness: "frozen_release" | "live_current";
  release: {
    releaseId: string;
    quarter: string;
    vintageLabel: string;
  } | null;
}

export interface ScoreFreshnessPresentation {
  label: string;
  ariaLabel: string;
}

/**
 * Plain-language presentation for a score row's Civica clock. The tag names
 * Civica, so a reader never mistakes the release quarter for a publisher
 * vintage (CLM-020).
 */
export function scoreFreshnessPresentation(
  row: ScoreFreshnessInput,
): ScoreFreshnessPresentation {
  if (row.freshness === "frozen_release") {
    if (!row.release) {
      throw new Error("Frozen score row is missing its release identity");
    }
    const quarter = row.release.quarter.replace("-", " ");
    return {
      label: `Civica release · ${quarter}`,
      ariaLabel: `Frozen Civica release: ${row.release.vintageLabel} (${row.release.releaseId})`,
    };
  }
  if (row.release) {
    throw new Error("Current score row cannot claim a frozen release identity");
  }
  return {
    label: "Current source data",
    ariaLabel: "Current source data, not part of the frozen Index release",
  };
}
