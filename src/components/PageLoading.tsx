import type { ReactNode } from "react";

/**
 * Loading state for a whole route. It holds at least one viewport, so the
 * footer starts below the fold and cannot jump when the page arrives, and
 * `hero` reserves the same band as the page's own `<PageHero>`.
 */
export function PageLoading({
  hero = false,
  children,
}: {
  hero?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="page-loading">
      <p className="sr-only" role="status">
        Loading
      </p>
      {hero ? <div className="skeleton page-loading__hero" /> : null}
      <div className="editorial-page editorial-page--full">{children}</div>
    </div>
  );
}

/** A placeholder bar shaped like the content it stands in for. */
export function Skeleton({
  shape,
}: {
  shape: "label" | "title" | "line" | "control" | "row" | "card";
}) {
  return <div className={`skeleton skeleton--${shape}`} />;
}
