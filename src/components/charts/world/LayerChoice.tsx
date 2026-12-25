"use client";

import { createContext, use, type ReactNode } from "react";

import { useQueryChoice } from "@/hooks/useQueryChoice";

const Choice = createContext<{ layer: string; choose: (layer: string) => void } | null>(null);

/** Holds which layer a map shows, for everything in its figure that depends on it. */
export function LayerChoice({ layers, first, param, children }: {
  layers: readonly string[];
  first: string;
  /** Query parameter that keeps the layer in the address. */
  param?: string;
  children: ReactNode;
}) {
  const [layer, choose] = useQueryChoice(param, layers, first);
  return <Choice value={{ layer, choose }}>{children}</Choice>;
}

/** Null on a map with one layer. */
export const useLayerChoice = () => use(Choice);

/** The words that belong to the layer on show. */
export function ByLayer({ words }: { words: Readonly<Record<string, ReactNode>> }) {
  const choice = useLayerChoice();
  return choice ? words[choice.layer] : null;
}
