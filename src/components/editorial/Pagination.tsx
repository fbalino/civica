import type { ReactNode } from "react";

import { formatPublicNumber } from "@/lib/i18n/presentation";

import { Button } from "./Button";

type PageTarget = { hrefFor: (page: number) => string; onPage?: undefined } | { hrefFor?: undefined; onPage: (page: number) => void };

/** Moves through a list too long for one page. Nothing is drawn for one page. */
export function Pagination({
  page,
  pageCount,
  hasNext = pageCount !== undefined && page < pageCount,
  label = "Pages",
  busy = false,
  ...target
}: {
  page: number;
  /** Leave it out when only the next page is known about, and say `hasNext`. */
  pageCount?: number;
  hasNext?: boolean;
  label?: string;
  busy?: boolean;
} & PageTarget) {
  if (page <= 1 && !hasNext) return null;
  const step = (to: number, words: ReactNode, rel: "prev" | "next") => {
    const outside = rel === "prev" ? to < 1 : !hasNext;
    return target.hrefFor && !outside ? (
      <Button size="sm" variant="secondary" href={target.hrefFor(to)} rel={rel}>
        {words}
      </Button>
    ) : (
      <Button size="sm" variant="secondary" disabled={outside || busy} onClick={target.onPage && (() => target.onPage(to))}>
        {words}
      </Button>
    );
  };
  return (
    <nav className="pagination" aria-label={label}>
      {step(page - 1, "Previous", "prev")}
      <span>
        Page {formatPublicNumber(page)}
        {pageCount === undefined ? null : ` of ${formatPublicNumber(pageCount)}`}
      </span>
      {step(page + 1, "Next", "next")}
    </nav>
  );
}

/** The rest of a list, in place. Says how much of it is on show. */
export function ShowMore({ shown, total, noun, busy = false, onMore }: { shown: number; total: number; /** In the plural: "parties". */ noun: string; busy?: boolean; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <div className="pagination">
      <span role="status">
        {formatPublicNumber(shown)} of {formatPublicNumber(total)} {noun}
      </span>
      <Button size="sm" variant="secondary" busy={busy} onClick={onMore}>
        Show more {noun}
      </Button>
    </div>
  );
}
