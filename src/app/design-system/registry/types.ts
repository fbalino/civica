import type { ReactNode } from "react";

/**
 * One component as `/design-system` shows it. The examples are the component
 * itself, so the page cannot describe something the site does not do. Each
 * engineer keeps their entries in a file beside this one; `index.ts` lists the
 * files.
 */
export interface RegistryEntry {
  /** The exported name, and the entry's anchor. */
  name: string;
  /** Where it is defined, from the root of the repository. */
  file: string;
  /** What it is for, in one sentence. */
  purpose: string;
  /** When to use it, and what to use instead. */
  rule: string;
  examples: readonly RegistryExample[];
}

export interface RegistryExample {
  /** The state or variant on show. */
  state: string;
  show: ReactNode;
  /** Give the example the full width. */
  wide?: boolean;
}

export interface RegistryGroup {
  id: string;
  title: string;
  entries: readonly RegistryEntry[];
}
