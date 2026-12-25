"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/editorial/Button";
import type { AtlasEntityChangeHistoryDocument } from "@/lib/atlas/change-history";
import { CHANGE_KINDS, CHANGED_FIELDS, CORRECTION_STATUSES } from "@/lib/factbook/reconcile/reader-language";
import { formatPublicDate } from "@/lib/i18n/presentation";

type Event = AtlasEntityChangeHistoryDocument["events"][number];

const PAGE_SIZE = 5;

async function fetchChanges(recordId: string, offset: number, signal: AbortSignal): Promise<AtlasEntityChangeHistoryDocument> {
  const response = await fetch(`/api/citations/fact/${encodeURIComponent(recordId)}/history?limit=${PAGE_SIZE}&offset=${offset}`, {
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as AtlasEntityChangeHistoryDocument;
}

const shown = (value: unknown) => (value === null || value === undefined || value === "" ? "nothing" : typeof value === "object" ? JSON.stringify(value) : String(value));

function Change({ event }: { event: Event }) {
  // The number beside a printed value says the same thing twice.
  const printed = event.changes.some((change) => change.field === "fact_value");
  const changes = event.changes.filter((change) => CHANGED_FIELDS[change.field] && !(printed && change.field === "fact_value_numeric"));
  return (
    <li>
      <p>
        <time dateTime={event.recordedAt}>{formatPublicDate(event.recordedAt, "short")}</time> {CHANGE_KINDS[event.changeKind]}
        {event.correction ? `, ${CORRECTION_STATUSES[event.correction.status]}` : null}. {event.reason}.
      </p>
      {changes.map((change) => (
        <p key={change.field} className="source-card__quiet">
          {CHANGED_FIELDS[change.field]}: {shown(change.before)} <span aria-hidden="true">→</span>
          <span className="sr-only">became</span> {shown(change.after)}
        </p>
      ))}
    </li>
  );
}

/** What changed in the record behind a figure, newest first. Asked for only once the reader opens the steps. */
export function RecordHistory({ recordId }: { recordId: string }) {
  const [events, setEvents] = useState<readonly Event[]>([]);
  const [status, setStatus] = useState<"loading" | "error" | "more" | "all">("loading");
  // Each request asks for what follows the changes already listed.
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchChanges(recordId, offset, controller.signal).then(
      (document) => {
        setEvents((listed) => [...listed.slice(0, offset), ...document.events]);
        setStatus(document.pagination.hasMore ? "more" : "all");
      },
      () => {
        if (!controller.signal.aborted) setStatus("error");
      },
    );
    return () => controller.abort();
  }, [recordId, offset, attempt]);

  const ask = (change: () => void) => () => {
    setStatus("loading");
    change();
  };

  return (
    <section className="record-history" aria-label="Changes to this record">
      <h2>Changes to this record</h2>
      {events.length > 0 ? (
        <ol>
          {events.map((event) => (
            <Change key={event.id} event={event} />
          ))}
        </ol>
      ) : null}
      <div role="status">
        {status === "loading" && events.length === 0 ? <p className="source-card__quiet">Loading.</p> : null}
        {status === "all" && events.length === 0 ? <p className="source-card__quiet">No change has been published.</p> : null}
        {status === "error" ? <p className="source-card__quiet">The changes could not be loaded. The figure and its sources are unaffected.</p> : null}
      </div>
      {status === "error" ? (
        <Button variant="text" size="sm" onClick={ask(() => setAttempt((count) => count + 1))}>
          Try again
        </Button>
      ) : null}
      {status === "more" || (status === "loading" && events.length > 0) ? (
        <Button variant="text" size="sm" busy={status === "loading"} onClick={ask(() => setOffset(events.length))}>
          Earlier changes
        </Button>
      ) : null}
    </section>
  );
}
