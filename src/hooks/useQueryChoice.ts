"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

// An array filtered on unsubscribe, as in use-jurisdiction-directory.
let listeners: Array<() => void> = [];

function subscribe(listener: () => void) {
  listeners = [...listeners, listener];
  window.addEventListener("popstate", listener);
  return () => {
    listeners = listeners.filter((each) => each !== listener);
    window.removeEventListener("popstate", listener);
  };
}

/**
 * One of a few choices, kept in the address when `param` names a query
 * parameter, so that a link opens on it. The address is read in the browser
 * only: the page itself stays the same cached page for every choice. The
 * fallback is never written, and a value that is not a choice is ignored.
 */
export function useQueryChoice(param: string | undefined, choices: readonly string[], fallback: string): [string, (choice: string) => void] {
  const [local, setLocal] = useState(fallback);
  const written = useSyncExternalStore(
    subscribe,
    () => (param ? new URLSearchParams(window.location.search).get(param) : null),
    () => null,
  );
  const choose = useCallback(
    (choice: string) => {
      if (!param) return setLocal(choice);
      const url = new URL(window.location.href);
      const kept = [...url.searchParams].filter(([key]) => key !== param);
      url.search = new URLSearchParams(choice === fallback ? kept : [...kept, [param, choice]]).toString();
      window.history.replaceState(window.history.state, "", url);
      listeners.forEach((listener) => listener());
    },
    [fallback, param],
  );
  if (!param) return [local, choose];
  return [written !== null && choices.includes(written) ? written : fallback, choose];
}
