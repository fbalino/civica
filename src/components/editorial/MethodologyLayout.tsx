import type { ReactNode } from "react";
import {
  ReaderSidebar,
  type ReaderSidebarItem,
} from "@/components/editorial/ReaderSidebar";
import { PageHeader, type PageHeaderProps } from "@/components/PageHeader";

interface MethodologyLayoutProps {
  /** The document's title and first sentence, across the whole page. */
  header?: PageHeaderProps;
  /** What a citation needs: the version, the date, the state. One line above the text. */
  facts?: readonly ReactNode[];
  items: ReadonlyArray<ReaderSidebarItem>;
  children: ReactNode;
}

/**
 * A document: its title over the page, its contents on the left, its text on
 * the right. The title comes first on the screen and in the source, so a
 * keyboard and a phone meet the parts in the same order.
 */
export function MethodologyLayout({ header, facts, items, children }: MethodologyLayoutProps) {
  return (
    <>
      {header ? <PageHeader {...header} /> : null}
      <div className="methodology-layout">
        <ReaderSidebar items={items} className="methodology-sidebar" />
        <div className="methodology-content">
          {facts ? (
            <ul className="document-facts">
              {facts.map((fact, i) => (
                <li key={i}>{fact}</li>
              ))}
            </ul>
          ) : null}
          {children}
        </div>
      </div>
    </>
  );
}
