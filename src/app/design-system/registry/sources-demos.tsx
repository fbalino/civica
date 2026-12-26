"use client";

import { SourceCardBody, type SourceCardBodyProps } from "@/components/sources/SourceCardBody";
import { SAMPLES } from "./sample-sources";

const nothing = () => {};

/** The card laid open on the page, so that every state can be seen at once. */
export function OpenCard({
  label,
  sample,
  state,
  ...props
}: Omit<SourceCardBodyProps, "onRetry" | "state"> & {
  label: string;
  sample?: keyof typeof SAMPLES;
  state?: SourceCardBodyProps["state"];
}) {
  const resolvedState: SourceCardBodyProps["state"] =
    state ?? { status: "ready", panel: SAMPLES[sample ?? "differ"].panel };
  return (
    <div className="ds-open-card">
      <p className="ds-open-card__name">{label}</p>
      <SourceCardBody {...props} state={resolvedState} onRetry={nothing} />
    </div>
  );
}
