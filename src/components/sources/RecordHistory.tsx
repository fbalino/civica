"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/editorial/Button";
import type { AtlasEntityChangeHistoryDocument } from "@/lib/atlas/change-history";
import { CHANGE_KINDS, CORRECTION_STATUSES } from "@/lib/factbook/reconcile/reader-language";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { describeChanges } from "./record-changes";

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

function Change({ event }: { event: Event }) {
  return (
    <li>
      <p>
        <time dateTime={event.recordedAt}>{formatPublicDate(event.recordedAt, "short")}</time> {CHANGE_KINDS[event.changeKind]}
        {event.correction ? `, ${CORRECTION_STATUSES[event.correction.status]}` : null}. {event.reason}.
      </p>
      {describeChanges(event.changes).map(({ field, name, values }) => (
        <p key={field} className="source-card__quiet">
          {values ? (
            <>
              {name}: {values.before} <span aria-hidden="true">→</span>
              <span className="sr-only">became</span> {values.after}
            </>
          ) : (
            `${name}: changed`
          )}
        </p>
      ))}
      <p className="source-card__quiet">
        Release {event.releaseId}, method {event.methodologyVersion}
      </p>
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
        {status === "all" && events.length === 0 ? <p className="source-card__quiet">No change is on record.</p> : null}
        {status === "all" || status === "more" ? (
          <p className="source-card__quiet">The list starts where Civica began to record changes by release. Earlier ones are not shown.</p>
        ) : null}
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
