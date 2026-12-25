import {
  monitoringRouteId,
  recordErrorMonitoringEvent,
} from "@/lib/platform/error-monitoring";
import { databaseFailureAbortsRender } from "@/lib/platform/cached-render";

/**
 * Leaves a trace when a page or route answers without data it tried to read.
 * The reader still gets the fallback. The log line comes first, with a fixed
 * label and no error detail, because in a database outage the monitoring row
 * cannot be written either. Silent without DATABASE_URL: the credential-free
 * build has no database to fail.
 */
export async function reportDegradedRead(
  operation: string,
  record: typeof recordErrorMonitoringEvent = recordErrorMonitoringEvent,
): Promise<void> {
  if (!databaseFailureAbortsRender()) return;
  const routeId = monitoringRouteId(operation);
  console.error(`[${routeId}] degraded_read`);
  await record({ surface: "server", routeId, errorCode: "route.degraded_read" });
}
