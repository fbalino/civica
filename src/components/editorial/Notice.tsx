import type { ReactNode } from "react";

/**
 * Something about the state of this page that changes how to read it: a part
 * that did not load, a form that was not sent. A mark in the state's colour,
 * then words.
 */
export function Notice({
  tone,
  title,
  live,
  children,
}: {
  tone: "success" | "warning" | "danger";
  title?: ReactNode;
  /** It appears after something the reader did: `alert` interrupts, `status` waits. */
  live?: "alert" | "status";
  children: ReactNode;
}) {
  return (
    <div className={`notice notice--${tone}`} role={live}>
      <div className="notice__words">
        {title ? <p className="notice__title">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

/** An aside that belongs to what is above it: a limit, a definition, a method. */
export function Note({ children }: { children: ReactNode }) {
  return <div className="note">{children}</div>;
}

/**
 * Where a list or a figure would be when there is none. The title says what is
 * missing; the rest says why, or what the reader can do.
 */
export function EmptyState({ title, action, children }: { title: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <p className="empty-state__title">{title}</p>
      {children ? <div className="empty-state__words">{children}</div> : null}
      {action}
    </div>
  );
}
