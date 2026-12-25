"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IntentLink } from "@/components/IntentLink";

/** Grace period that lets the pointer cross a corner on its way to the panel. */
const HOVER_CLOSE_DELAY_MS = 120;

/**
 * One header dropdown: a disclosure button and a panel of plain links.
 *
 * - The pointer opens it on hover; the button toggles it for keyboard, touch,
 *   and mouse. A click on a menu that hover already opened keeps it open.
 * - Escape closes it from anywhere and returns focus to the button when focus
 *   was inside. Leaving with Tab closes it too.
 * - The pointer leaving closes it, unless a keyboard reader is inside: a mouse
 *   nudge must not take the link they are on away.
 * - A closed panel is not rendered, so its links are never invisible tab stops.
 *
 * Give `href` when the section has its own landing page: the label is then a
 * link and the chevron beside it is the button. This is a disclosure, not an
 * ARIA menu, so Tab moves through the links and there are no menu roles.
 */
export function NavDropdown({
  label,
  href,
  active,
  panelLabel,
  children,
}: {
  label: string;
  href?: string;
  active: boolean;
  panelLabel: string;
  /** Panel content; call `close` when a link inside it is followed. */
  children: (close: () => void) => ReactNode;
}) {
  const [openedBy, setOpenedBy] = useState<"hover" | "click" | null>(null);
  const open = openedBy !== null;
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const close = () => setOpenedBy(null);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // On the document so Escape also dismisses a menu opened by hover, when
  // focus is somewhere else on the page.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (rootRef.current?.contains(document.activeElement)) {
        buttonRef.current?.focus();
      }
      setOpenedBy(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="nav-dropdown"
      onMouseEnter={() => {
        clearTimeout(closeTimer.current);
        setOpenedBy((current) => current ?? "hover");
      }}
      onMouseLeave={() => {
        closeTimer.current = setTimeout(() => {
          if (!rootRef.current?.querySelector(":focus-visible")) close();
        }, HOVER_CLOSE_DELAY_MS);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      {href ? (
        <IntentLink
          href={href}
          className="nav-link"
          aria-current={active ? "true" : undefined}
          onClick={close}
        >
          {label}
        </IntentLink>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        className={href ? "nav-dropdown-toggle" : "nav-dropdown-trigger"}
        aria-current={!href && active ? "true" : undefined}
        aria-label={href ? `${label} menu` : undefined}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() =>
          setOpenedBy((current) => (current === "click" ? null : "click"))
        }
      >
        {href ? null : label}
        <ChevronDown
          className="nav-dropdown-chevron"
          aria-hidden="true"
          focusable="false"
        />
      </button>
      {open ? (
        <div
          id={id}
          className="nav-dropdown-menu"
          role="group"
          aria-label={panelLabel}
        >
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}
