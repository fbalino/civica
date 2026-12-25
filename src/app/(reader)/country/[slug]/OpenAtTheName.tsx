"use client";

import { useLayoutEffect } from "react";

import { latestArrival, opensAtTop } from "@/lib/routing/arrival";

/**
 * Opens a country at its name. After a navigation Next.js scrolls to the part
 * of the page that changed, which it takes to be what the tab shows: on a phone
 * that lies more than a screen below the name. This part is mounted once for each
 * country, so moving between its tabs keeps Next's own place. It has to stand
 * after the page in the layout: effects run in that order, and the last one
 * decides.
 */
export function OpenAtTheName() {
  useLayoutEffect(() => {
    if (opensAtTop(latestArrival())) window.scrollTo(0, 0);
  }, []);
  return null;
}
