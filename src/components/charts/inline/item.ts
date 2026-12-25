import type { CSSProperties } from "react";
import { round2 } from "@/lib/charts/measure";

/** What a caller may put on the element of one value, such as its anchor. */
export type ItemAttributes = { id?: string } & { [data: `data-${string}`]: string | undefined };

/** A mark's place in the order the figure draws itself, from 0 to 1. */
export const at = (index: number, count: number) => ({ "--at": round2(count > 1 ? index / (count - 1) : 0) }) as CSSProperties;
