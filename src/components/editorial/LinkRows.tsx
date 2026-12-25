import Link from "next/link";
import type { ReactNode } from "react";

import "./link-rows.css";

export interface LinkRow {
  href: string;
  title: ReactNode;
  /** One or two sentences on what is there. */
  text?: ReactNode;
  /** At the end of the row: a state, a date, a count. */
  meta?: ReactNode;
}

/** Places a reader can go next, one to a line, with what each one holds. */
export function LinkRows({ rows, label }: { rows: readonly LinkRow[]; label?: string }) {
  return (
    <ul className="link-rows" aria-label={label}>
      {rows.map(({ href, title, text, meta }) => (
        <li key={href}>
          <Link href={href}>{title}</Link>
          {text ? <span className="link-rows__text">{text}</span> : null}
          {meta ? <span className="link-rows__meta">{meta}</span> : null}
        </li>
      ))}
    </ul>
  );
}
