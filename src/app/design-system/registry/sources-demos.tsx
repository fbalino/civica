"use client";

import { SourceCardBody, type SourceCardBodyProps } from "@/components/sources/SourceCardBody";

const nothing = () => {};

/** The card laid open on the page, so that every state can be seen at once. */
export function OpenCard({ label, ...props }: Omit<SourceCardBodyProps, "onRetry"> & { label: string }) {
  return (
    <div className="ds-open-card">
      <p className="ds-open-card__name">{label}</p>
      <SourceCardBody {...props} onRetry={nothing} />
    </div>
  );
}
