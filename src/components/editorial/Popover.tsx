"use client";

import { X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import type { Side } from "@/lib/ui/placement";
import { Sheet } from "./Sheet";
import { floatingRoot, useAnchored } from "./useAnchored";

/** A pointer at rest opens it; one that just left another card opens it at once. */
const REST_MS = 250;
const WARM_MS = 60;
const WARM_FOR_MS = 300;
/** Time to cross the gap between the trigger and the card. */
const LINGER_MS = 200;
const PHONE = "(max-width: 767px)";
const DEFAULT_SIDES: readonly Side[] = ["below", "above", "right", "left"];
const TABBABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex='0']";

let lastClosedAt = 0;
const restTime = () => (Date.now() - lastClosedAt < WARM_FOR_MS ? WARM_MS : REST_MS);

export interface PopoverProps {
  /** Names the card, at its top and for a screen reader. */
  label: string;
  /** What the trigger shows. */
  trigger: ReactNode;
  triggerClassName?: string;
  /** Name of the trigger, when what it shows does not say enough. */
  triggerLabel?: string;
  /** Where the trigger leads without scripts, or in a new tab. Makes it a link. */
  href?: string;
  /** The card. Pressing anything in it marked `data-close` closes it. */
  children: ReactNode;
  /** Also open when a mouse rests on the trigger. A click then pins it. */
  hover?: boolean;
  sides?: readonly Side[];
  /** Called when it opens and closes, for instance to fetch its contents. */
  onOpenChange?: (open: boolean) => void;
}

/**
 * A small card about one thing on the page. It opens from a button beside or
 * under it, never traps the reader, and closes on Escape, on a press outside,
 * and on tabbing past its end. Its name and its close button stay while the
 * rest scrolls. On a phone the same contents come up as a Sheet.
 */
export function Popover({
  label,
  trigger,
  triggerClassName,
  triggerLabel,
  href,
  children,
  hover = false,
  sides = DEFAULT_SIDES,
  onOpenChange,
}: PopoverProps) {
  const [mode, setMode] = useState<"closed" | "hovered" | "pinned" | "sheet">("closed");
  const floating = mode === "hovered" || mode === "pinned";
  const cardRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const armed = useRef(false);
  const focusCard = useRef(false);
  const cardId = useId();
  // Known from the first opening on; a card inside a modal dialog stays in it.
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useAnchored(triggerRef, cardRef, { open: floating, sides, align: "start" });

  const change = useCallback(
    (next: typeof mode) => {
      clearTimeout(timer.current);
      setMode(next);
      if (next !== "closed") setRoot(floatingRoot(triggerRef.current));
      if ((next === "closed") !== (mode === "closed")) onOpenChange?.(next !== "closed");
      if (next === "closed") lastClosedAt = Date.now();
    },
    [mode, onOpenChange],
  );
  const close = useCallback(
    (returnFocus = true) => {
      change("closed");
      if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
    },
    [change],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!floating) return;
    if (focusCard.current) cardRef.current?.focus({ preventScroll: true });
    focusCard.current = false;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // A dialog around it takes the next Escape.
      event.preventDefault();
      event.stopPropagation();
      close(mode === "pinned" || cardRef.current?.contains(document.activeElement));
    };
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (!cardRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [floating, mode, close]);

  const Trigger = href === undefined ? "button" : "a";
  const linger = () => {
    if (mode === "hovered") timer.current = setTimeout(() => close(false), LINGER_MS);
  };

  const handlers = {
    onClick: (event: MouseEvent<HTMLElement>) => {
      // A trigger that is a link still opens in a new tab when asked to.
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      if (mode === "pinned") return close(false);
      if (matchMedia(PHONE).matches) return change("sheet");
      focusCard.current = event.detail === 0;
      if (mode === "hovered" && focusCard.current) cardRef.current?.focus({ preventScroll: true });
      change("pinned");
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === " " && event.currentTarget.tagName === "A") {
        event.preventDefault();
        event.currentTarget.click();
      } else if (event.key === "Tab" && !event.shiftKey && floating) {
        event.preventDefault();
        change("pinned");
        cardRef.current?.focus({ preventScroll: true });
      }
    },
    // Moving, not entering: a page that scrolls under a still pointer opens nothing.
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!hover || event.pointerType !== "mouse" || (!event.movementX && !event.movementY)) return;
      if (mode === "hovered") return clearTimeout(timer.current);
      if (mode !== "closed" || armed.current || matchMedia(PHONE).matches) return;
      armed.current = true;
      timer.current = setTimeout(() => change("hovered"), restTime());
    },
    onPointerLeave: () => {
      armed.current = false;
      if (mode === "closed") clearTimeout(timer.current);
      linger();
    },
  };

  /** The card sits at the end of the page; Tab passes through it as if it came after the trigger. */
  const onCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(TABBABLE)].filter((stop) => stop.getClientRects().length > 0);
    const active = document.activeElement;
    if (event.shiftKey && (active === event.currentTarget || active === stops[0])) {
      event.preventDefault();
      close();
    } else if (!event.shiftKey && (active === stops.at(-1) || stops.length === 0)) {
      // From the trigger, the browser's own Tab goes on to what follows it.
      close();
    }
  };

  return (
    <>
      <Trigger
        ref={triggerRef}
        {...(href === undefined ? { type: "button" as const } : { href })}
        className={triggerClassName}
        aria-label={triggerLabel}
        // In a table, SourceDotNavigation may set its tab stop before this has hydrated.
        suppressHydrationWarning
        aria-haspopup="dialog"
        aria-expanded={mode !== "closed"}
        aria-controls={floating ? cardId : undefined}
        {...handlers}
      >
        {trigger}
      </Trigger>
      {root && floating
        ? createPortal(
            <div
              ref={cardRef}
              id={cardId}
              role="dialog"
              aria-label={label}
              tabIndex={-1}
              className="popover"
              data-pinned={mode === "pinned" ? "" : undefined}
              onKeyDown={onCardKeyDown}
              onPointerEnter={() => clearTimeout(timer.current)}
              onPointerLeave={linger}
              onPointerDown={() => change("pinned")}
              onClick={(event) => {
                if ((event.target as Element).closest("[data-close]")) close();
              }}
            >
              <p className="popover__title">{label}</p>
              <div className="popover__body" data-scroller>
                {children}
              </div>
              {/* Drawn beside the name, and last for Tab: the contents come first. */}
              {mode === "pinned" ? (
                <button type="button" className="icon-button icon-button--sm popover__close" aria-label="Close" onClick={() => close()}>
                  <X aria-hidden />
                </button>
              ) : null}
            </div>,
            root,
          )
        : null}
      {root
        ? createPortal(
            <Sheet label={label} open={mode === "sheet"} onClose={() => close()}>
              {children}
            </Sheet>,
            root,
          )
        : null}
    </>
  );
}
