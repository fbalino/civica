import {
  monitoringRouteId,
  recordErrorMonitoringEvent,
} from "@/lib/platform/error-monitoring";
import { databaseFailureAbortsRender } from "@/lib/platform/cached-render";

const RECORD_WAIT_MS = 250;

/**
 * Leaves a trace when a page or route answers without data it tried to read.
 * The reader still gets the fallback, delayed by at most a quarter second.
 *
 * The log line comes first, with a fixed label and no error detail: in a
 * database outage the monitoring row cannot be written either. The row is
 * written only by a production build, as in `instrumentation.ts`, so a
 * development server never reports its own timeouts as site errors. Without
 * DATABASE_URL there is no database to fail and nothing is reported.
 */
export async function reportDegradedRead(
  operation: string,
  record: typeof recordErrorMonitoringEvent = recordErrorMonitoringEvent,
): Promise<void> {
  if (!databaseFailureAbortsRender()) return;
  const routeId = monitoringRouteId(operation);
  console.error(`[${routeId}] degraded_read`);
  if (process.env.NODE_ENV !== "production") return;
  await Promise.race([
    record({ surface: "server", routeId, errorCode: "route.degraded_read" }),
    new Promise((resolve) => setTimeout(resolve, RECORD_WAIT_MS)),
  ]);
}
