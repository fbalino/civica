import type { ReactNode } from "react";

import { Breadcrumbs, type Crumb } from "@/components/editorial/Breadcrumbs";
import { Plate } from "@/components/Plate";

export interface PageHeaderProps {
  title: ReactNode;
  /** One or two sentences: what the page holds and where it comes from. */
  description?: ReactNode;
  /** The trail after Home. The last item is this page and has no `href`. */
  breadcrumbs?: readonly Crumb[];
  /** Art, only where it shows something the page is about. It needs a caption. */
  plate?: { src: string; darkSrc?: string | null; caption?: string; size?: { width: number; height: number } };
  /** For an article: its picture takes more of the page than its title, and both start on one line. */
  largePlate?: boolean;
  /** For a title of one or two words. */
  display?: boolean;
  /** Search and filters, under the text. */
  children?: ReactNode;
  titleId?: string;
  /** Only /design-system passes another tag, to show a header that is not one. */
  titleAs?: "h1" | "p";
}

/**
 * The heading of a page: a statement in large type, and beside it the sentence
 * that explains it or a framed plate. Nothing sits above the title but the
 * breadcrumbs, and nothing sits behind it.
 */
export function PageHeader({
  title,
  description,
  breadcrumbs,
  plate,
  largePlate = false,
  display = false,
  children,
  titleId = "page-header-title",
  titleAs: Title = "h1",
}: PageHeaderProps) {
  const heading = (
    <Title id={titleId} className={`page-header__title${display ? " page-header__title--display" : ""}`}>
      {title}
    </Title>
  );
  const lede = description ? <p className="page-header__lede">{description}</p> : null;
  const tools = children ? <div className="page-header__tools">{children}</div> : null;

  return (
    <section className={`page-header${plate ? " page-header--plate" : ""}${plate && largePlate ? " page-header--plate-large" : ""}`} aria-labelledby={titleId}>
      {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className="page-header__grid">
        {plate ? (
          <>
            <div className="page-header__text">
              {heading}
              {lede}
              {tools}
            </div>
            <Plate {...plate} sizes={largePlate ? "(max-width: 959px) 100vw, 50rem" : "(max-width: 479px) 100vw, 30rem"} priority />
          </>
        ) : (
          <>
            {heading}
            {lede}
          </>
        )}
      </div>
      {plate ? null : tools}
    </section>
  );
}
