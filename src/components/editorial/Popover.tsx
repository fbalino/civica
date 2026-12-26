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
  type RefObject,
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

/** Shared timing for hover-triggered cards across Popover and delegated triggers. */
export const POPOVER_TIMING = { REST_MS, WARM_MS, WARM_FOR_MS, LINGER_MS, PHONE } as const;
export const popoverRestTime = () => (Date.now() - lastClosedAt < WARM_FOR_MS ? WARM_MS : REST_MS);
export const markPopoverClosed = () => {
  lastClosedAt = Date.now();
};

export type PopoverMode = "closed" | "hovered" | "pinned" | "sheet";

export interface PopoverSurfaceProps {
  /** Names the card, at its top and for a screen reader. */
  label: string;
  /** Ref to the trigger element the card anchors beside. */
  anchorRef: RefObject<HTMLElement | null>;
  /** Portal mount root, resolved when opening so a card inside a modal stays inside it. */
  root: HTMLElement | null;
  mode: PopoverMode;
  cardId: string;
  sides?: readonly Side[];
  /** Move focus into the card once it opens, for keyboard triggers. */
  focusCard?: boolean;
  onFocusHandled?: () => void;
  onPin: () => void;
  onClose: (returnFocus?: boolean) => void;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  children: ReactNode;
}

/**
 * The floating card and mobile Sheet shared by `Popover` and delegated source
 * triggers. Anchors beside `anchorRef`, closes on Escape, outside press, and
 * tabbing past its end.
 */
export function PopoverSurface({
  label,
  anchorRef,
  root,
  mode,
  cardId,
  sides = DEFAULT_SIDES,
  focusCard = false,
  onFocusHandled,
  onPin,
  onClose,
  onPointerEnter,
  onPointerLeave,
  children,
}: PopoverSurfaceProps) {
  const floating = mode === "hovered" || mode === "pinned";
  const cardRef = useRef<HTMLDivElement>(null);
  useAnchored(anchorRef, cardRef, { open: floating, sides, align: "start" });

  useEffect(() => {
    if (!floating) return;
    if (focusCard) {
      cardRef.current?.focus({ preventScroll: true });
      onFocusHandled?.();
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // A dialog around it takes the next Escape.
      event.preventDefault();
      event.stopPropagation();
      onClose(mode === "pinned" || cardRef.current?.contains(document.activeElement));
    };
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (!cardRef.current?.contains(target) && !anchorRef.current?.contains(target)) onClose(false);
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [floating, mode, focusCard, onFocusHandled, onClose, anchorRef]);

  /** The card sits at the end of the page; Tab passes through it as if it came after the trigger. */
  const onCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(TABBABLE)].filter((stop) => stop.getClientRects().length > 0);
    const active = document.activeElement;
    if (event.shiftKey && (active === event.currentTarget || active === stops[0])) {
      event.preventDefault();
      onClose(true);
    } else if (!event.shiftKey && (active === stops.at(-1) || stops.length === 0)) {
      // From the trigger, the browser's own Tab goes on to what follows it.
      onClose(true);
    }
  };

  if (!root) return null;

  return (
    <>
      {floating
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
              onPointerEnter={onPointerEnter}
              onPointerLeave={onPointerLeave}
              onPointerDown={onPin}
              onClick={(event) => {
                if ((event.target as Element).closest("[data-close]")) onClose(true);
              }}
            >
              <p className="popover__title">{label}</p>
              <div className="popover__body" data-scroller>
                {children}
              </div>
              {/* Drawn beside the name, and last for Tab: the contents come first. */}
              {mode === "pinned" ? (
                <button type="button" className="icon-button icon-button--sm popover__close" aria-label="Close" onClick={() => onClose(true)}>
                  <X aria-hidden />
                </button>
              ) : null}
            </div>,
            root,
          )
        : null}
      {createPortal(
        <Sheet label={label} open={mode === "sheet"} onClose={() => onClose(true)}>
          {children}
        </Sheet>,
        root,
      )}
    </>
  );
}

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
  const [mode, setMode] = useState<PopoverMode>("closed");
  const [focusCard, setFocusCard] = useState(false);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const floating = mode === "hovered" || mode === "pinned";
  const triggerRef = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const armed = useRef(false);
  const cardId = useId();

  const change = useCallback(
    (next: PopoverMode) => {
      clearTimeout(timer.current);
      setMode(next);
      if (next !== "closed") setRoot(floatingRoot(triggerRef.current));
      if ((next === "closed") !== (mode === "closed")) onOpenChange?.(next !== "closed");
      if (next === "closed") markPopoverClosed();
    },
    [mode, onOpenChange],
  );
  const close = useCallback(
    (returnFocus = true) => {
      setFocusCard(false);
      change("closed");
      if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
    },
    [change],
  );
  const clearFocusCard = useCallback(() => setFocusCard(false), []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const Trigger = href === undefined ? "button" : "a";
  const linger = useCallback(() => {
    if (mode === "hovered") timer.current = setTimeout(() => close(false), LINGER_MS);
  }, [mode, close]);

  const handlers = {
    onClick: (event: MouseEvent<HTMLElement>) => {
      // A trigger that is a link still opens in a new tab when asked to.
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      if (mode === "pinned") return close(false);
      if (matchMedia(PHONE).matches) return change("sheet");
      if (event.detail === 0) setFocusCard(true);
      change("pinned");
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === " " && event.currentTarget.tagName === "A") {
        event.preventDefault();
        event.currentTarget.click();
      } else if (event.key === "Tab" && !event.shiftKey && floating) {
        event.preventDefault();
        setFocusCard(true);
        change("pinned");
      }
    },
    // Moving, not entering: a page that scrolls under a still pointer opens nothing.
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!hover || event.pointerType !== "mouse" || (!event.movementX && !event.movementY)) return;
      if (mode === "hovered") return clearTimeout(timer.current);
      if (mode !== "closed" || armed.current || matchMedia(PHONE).matches) return;
      armed.current = true;
      timer.current = setTimeout(() => change("hovered"), popoverRestTime());
    },
    onPointerLeave: () => {
      armed.current = false;
      if (mode === "closed") clearTimeout(timer.current);
      linger();
    },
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
      <PopoverSurface
        label={label}
        anchorRef={triggerRef}
        root={root}
        mode={mode}
        cardId={cardId}
        sides={sides}
        focusCard={focusCard}
        onFocusHandled={clearFocusCard}
        onPin={() => change("pinned")}
        onClose={close}
        onPointerEnter={() => clearTimeout(timer.current)}
        onPointerLeave={linger}
      >
        {children}
      </PopoverSurface>
    </>
  );
}
