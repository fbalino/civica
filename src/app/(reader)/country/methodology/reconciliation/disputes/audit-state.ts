import type { PublicAuditLogRow } from "@/lib/db/queries-data-disputes";

export type AuditCacheEntry = PublicAuditLogRow[] | "loading" | "error";

export function shouldLoadAudit(entry: AuditCacheEntry | undefined): boolean {
  return entry === undefined || entry === "error";
}

export async function fetchAuditEntry(
  disputeId: string,
  loader: (id: string) => Promise<PublicAuditLogRow[]>,
  onState: (state: AuditCacheEntry) => void,
  isMounted: () => boolean,
): Promise<void> {
  if (!isMounted()) return;
  onState("loading");
  try {
    const rows = await loader(disputeId);
    if (isMounted()) onState(rows);
  } catch {
    if (isMounted()) onState("error");
  }
}
