import type { ReactNode } from "react";

import { DATA_VALUE_STATUS_META, dataValueStatusLabel, type DataValueStatus } from "@/lib/data/value-state";

/**
 * A value, or in its place the words for why there is none. Absence is neither
 * good nor bad, so it takes the pale hatch every chart uses for it, never the
 * colour of a warning. A disputed value is still shown.
 */
export function DataValueState({
  status,
  reason,
  label,
  children,
}: {
  status: DataValueStatus;
  /** Why, for this value. Read out after the words. Other words of the page's own stand by themselves. */
  reason?: string | null;
  /** Other words for the same absence, where the page has its own. */
  label?: string;
  children?: ReactNode;
}) {
  if (status === "observed") return <>{children}</>;
  const meta = DATA_VALUE_STATUS_META[status];
  return (
    <>
      {meta.exposesValue && children ? <>{children} </> : null}
      <span className="value-state" data-value-status={status}>
        {label ?? dataValueStatusLabel(status)}
        {reason || !label ? <span className="sr-only">. {reason || meta.description}</span> : null}
      </span>
    </>
  );
}
