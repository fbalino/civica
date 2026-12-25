"use client";

import { SourceCardBody, type SourceCardBodyProps } from "@/components/sources/SourceCardBody";

const nothing = () => {};

/** The card laid open on the page, so that every state can be seen at once. */
export function OpenCard(props: Omit<SourceCardBodyProps, "onRetry">) {
  return (
    <div className="ds-open-card">
      <SourceCardBody {...props} onRetry={nothing} />
    </div>
  );
}
