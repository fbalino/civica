import type { ReactNode } from "react";

import { Breadcrumbs, type Crumb } from "./Breadcrumbs";

type EditorialWidth = "text" | "full";

interface EditorialPageProps {
  children: ReactNode;
  /**
   * Both sit on the page grid. "text" keeps the whole column at reading
   * width, for a page that is only prose; "full" lets tables and figures use
   * the grid while paragraphs keep their measure. Documents with contents on
   * the left use `<MethodologyLayout>` instead. DESIGN.md, "Picking the layout".
   */
  width?: EditorialWidth;
  /**
   * Override the wrapper className entirely. When set, the default
   * `editorial-page` class and `width` modifier are NOT applied —
   * legacy pages that ship their own layout pass their custom class
   * here for backwards compatibility.
   */
  className?: string;
  /** The trail after Home. The last item is this page and has no `href`. */
  breadcrumbs?: readonly Crumb[];
  title?: ReactNode;
  meta?: ReactNode;
  footer?: ReactNode;
}

export function EditorialPage({
  children,
  width = "text",
  className,
  breadcrumbs,
  title,
  meta,
  footer,
}: EditorialPageProps) {
  const wrapClass = className ?? `editorial-page${width === "text" ? " editorial-page--text" : ""}`;

  return (
    <div className={wrapClass}>
      {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
      {title || meta ? (
        <header className="editorial-header">
          {title ? <h1 className="editorial-page-title">{title}</h1> : null}
          {meta ? <div className="editorial-meta">{meta}</div> : null}
        </header>
      ) : null}
      {children}
      {footer ? (
        <footer className="editorial-footer-nav">{footer}</footer>
      ) : null}
    </div>
  );
}
