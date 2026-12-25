import type { CSSProperties } from "react";

import "./class-mark.css";

/**
 * The small mark of a class beside words: a country's name, or a line of a
 * key. The words always say the class; the mark only repeats it. `null` is a
 * country its publisher does not class.
 */
export function ClassMark({ color, round = false }: { color: string | null; round?: boolean }) {
  return (
    <span
      className="class-mark"
      data-round={round ? "" : undefined}
      data-empty={color === null ? "" : undefined}
      style={color === null ? undefined : ({ "--class-mark": color } as CSSProperties)}
      aria-hidden="true"
    />
  );
}
