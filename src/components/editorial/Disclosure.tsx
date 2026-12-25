import type { ComponentProps, ReactNode } from "react";

/**
 * Something a reader may want, folded until asked for. The browser's own
 * details element: it opens without scripts, find-in-page opens it, and
 * several with the same `name` close one another.
 */
export function Disclosure({
  summary,
  meta,
  look = "row",
  className,
  children,
  ...props
}: {
  summary: ReactNode;
  /** At the end of the row: how many, how old. */
  meta?: ReactNode;
  /** `row` spans the column, for a list of them. `line` is a few words under a figure. */
  look?: "row" | "line";
} & ComponentProps<"details">) {
  return (
    <details className={["disclosure", `disclosure--${look}`, className].filter(Boolean).join(" ")} {...props}>
      <summary>
        <span className="disclosure__summary">{summary}</span>
        {meta ? <span className="disclosure__meta">{meta}</span> : null}
      </summary>
      <div className="disclosure__body">{children}</div>
    </details>
  );
}
