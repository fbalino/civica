import { REGIME_CLASSES } from "@/lib/charts/palette";

export interface RegimeMark {
  label: string;
  color: string;
  round: boolean;
}

/** Civica holds no class: V-Dem may well give one. */
export const NO_REGIME_CLASS = "No V-Dem class on record";

/** The mark of V-Dem's class for a country, from its stored value. Null where none is on record. */
export function regimeMark(value: string | null | undefined): RegimeMark | null {
  const found = REGIME_CLASSES.find(({ key }) => key === value);
  return found ? { label: found.label, color: found.color, round: /democracy$/i.test(found.key) } : null;
}
