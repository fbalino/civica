/**
 * How the reader came to the page being shown, for a page that has to decide
 * where to open. `instrumentation-client.ts` reports every navigation as it
 * starts, before the new page is drawn.
 */
export type NavigationKind = "push" | "replace" | "traverse";

export interface Arrival {
  kind: NavigationKind;
  /** The address asks for one place in the page. */
  toSection: boolean;
}

let latest: Arrival | null = null;

export function noteNavigation(url: string, kind: NavigationKind): void {
  latest = { kind, toSection: url.includes("#") };
}

export const latestArrival = (): Arrival | null => latest;

/**
 * Whether a page the reader has just entered must open at its very top. Not
 * after Back or Forward, which return to where they were; not for a link to a
 * section; and not on a page load, which the browser places itself (null).
 */
export const opensAtTop = (arrival: Arrival | null): boolean => arrival !== null && arrival.kind !== "traverse" && !arrival.toSection;
