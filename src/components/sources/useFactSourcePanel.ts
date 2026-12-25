"use client";

/**
 * Fetches the records behind one figure when its card opens.
 *
 * A page carries only a compact reference for each figure; every record, the
 * reason and the steps come from `/api/facts/:jurisdictionId/:factKey/panel`.
 * A panel is kept for the life of the tab, so a card opens at once the second
 * time. Closing the card before an answer drops the request.
 */
import { useCallback, useEffect, useState } from "react";

import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";

export type FactSourcePanelState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; panel: FactSourcePanel };

/** A pointer that sweeps a column of figures opens each card for a moment. None of those may spend a request. */
const SETTLE_MS = 150;

const cache = new Map<string, FactSourcePanel>();

async function fetchPanel(key: string, signal: AbortSignal): Promise<FactSourcePanel> {
  const response = await fetch(`/api/facts/${key}/panel`, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  // The server checks the answer against `zFactSourcePanel`. Here only a tab
  // older than the server, or the reverse, can go wrong.
  const panel = (await response.json()) as FactSourcePanel;
  if (panel.schemaVersion !== "fact-source-panel/v1" || !panel.comparison) throw new Error("Unsupported fact source panel");
  return panel;
}

export function useFactSourcePanel(jurisdictionId: string, factKey: string, open: boolean): { state: FactSourcePanelState; retry: () => void } {
  const key = `${encodeURIComponent(jurisdictionId)}/${encodeURIComponent(factKey)}`;
  const [settled, setSettled] = useState<{ key: string; failed: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const cached = cache.get(key);
  const state: FactSourcePanelState = cached
    ? { status: "ready", panel: cached }
    : { status: settled?.key === key && settled.failed ? "error" : "loading" };

  useEffect(() => {
    if (!open || cache.has(key)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchPanel(key, controller.signal).then(
        (panel) => {
          cache.set(key, panel);
          setSettled({ key, failed: false });
        },
        () => {
          if (!controller.signal.aborted) setSettled({ key, failed: true });
        },
      );
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
      // A card that closes after a failure starts again when it reopens.
      setSettled(null);
    };
  }, [open, key, attempt]);

  const retry = useCallback(() => {
    setSettled(null);
    setAttempt((count) => count + 1);
  }, []);

  return { state, retry };
}
