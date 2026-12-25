"use client";

import { EventTrajectories, type EventTrajectoriesProps } from "@/components/charts/time";

/**
 * The kit's figure, drawn from its samples in the browser as well as on the
 * server. Ten of them on one page would otherwise send every line and dot
 * twice, once as HTML and once as instructions for React.
 */
export function CaseTrajectories(props: EventTrajectoriesProps) {
  return <EventTrajectories {...props} />;
}
