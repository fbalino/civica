import type { ReactNode } from "react";

/**
 * One component as `/design-system` shows it. The examples are the component
 * itself, so the page cannot describe something the site does not do. Its
 * properties are read from its types (`npm run generate:design-system`), and
 * `npm run validate:design-system` fails when a shared component has no entry.
 */
export interface RegistryEntry {
  /** The exported name, and the entry's anchor. */
  name: string;
  /** Other exports of the same file that this entry shows. */
  covers?: readonly string[];
  /** Where it is defined, from the root of the repository. */
  file: string;
  /** What it is for, in one sentence. */
  purpose: string;
  /** When to use it, and what to use instead. */
  rule: string;
  /** Where to see it, for something that stands on every page. */
  seenAt?: string;
  examples: readonly RegistryExample[];
}

export interface RegistryExample {
  /** The state or variant on show. */
  state: string;
  show: ReactNode;
  /** Give the example the full width. */
  wide?: boolean;
}

/** One page of `/design-system`. */
export interface RegistryGroup {
  id: string;
  title: string;
  /** What the parts have in common, in a sentence or two. */
  intro: string;
  entries: readonly RegistryEntry[];
}
