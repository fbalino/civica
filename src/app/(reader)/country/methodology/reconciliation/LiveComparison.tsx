"use client";

import { SourceComparison, type SourceComparisonProps } from "@/components/sources/SourceComparison";

/**
 * The shared comparison, given only its records. The page holds several, and
 * this way each is sent once as HTML and once as a short list of records.
 */
export function LiveComparison(props: Pick<SourceComparisonProps, "panel" | "place" | "size" | "id">) {
  return <SourceComparison {...props} />;
}
