"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";

export interface SheetProps {
  /** Names the dialog. Shown at its top unless `hideLabel`. */
  label: string;
  hideLabel?: boolean;
  open: boolean;
  /** The reader asked to close it. Set `open` to false in response. */
  onClose: () => void;
  /**
   * `bottom`: choices or details, on a phone. `end`: a tool that stays beside
   * the page. `full`: a map or a picture that needs the whole window.
   */
  side?: "bottom" | "end" | "full";
  /** Controls beside the close button. */
  actions?: ReactNode;
  /**
   * Pressing anything in it marked `data-close` closes the sheet. The focus
   * starts on the close button, or on what is marked `data-first-focus`.
   */
  children: ReactNode;
}

/** How far or how fast a pull must be to close the sheet. */
const PULL_SHARE = 0.25;
const FLICK_PX_PER_MS = 0.4;

/**
 * Pull a bottom sheet down to close it: from its top edge at any time, from
 * its contents only once they are scrolled to the top.
 */
function usePull(ref: React.RefObject<HTMLDialogElement | null>, active: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const sheet = ref.current;
    if (!active || !sheet) return;
    let start: { x: number; y: number; time: number } | null = null;
    let pulling = false;
    let distance = 0;
    const settle = () => {
      start = null;
      pulling = false;
      distance = 0;
      delete sheet.dataset.pulling;
      sheet.style.removeProperty("--pull");
    };
    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return settle();
      const handle = (event.target as Element).closest(".sheet__top") !== null;
      const scroller = sheet.querySelector(".sheet__body");
      if (!handle && (scroller?.scrollTop ?? 0) > 0) return;
      start = { x: event.touches[0].clientX, y: event.touches[0].clientY, time: event.timeStamp };
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const down = event.touches[0].clientY - start.y;
      const across = Math.abs(event.touches[0].clientX - start.x);
      if (!pulling) {
        if (Math.abs(down) < 6 && across < 6) return;
        if (down <= across) return void (start = null);
        pulling = true;
        sheet.dataset.pulling = "";
      }
      if (event.cancelable) event.preventDefault();
      distance = Math.max(0, down);
      sheet.style.setProperty("--pull", `${Math.round(distance)}px`);
    };
    const onEnd = (event: TouchEvent) => {
      const speed = start ? distance / Math.max(1, event.timeStamp - start.time) : 0;
      const far = distance > sheet.offsetHeight * PULL_SHARE || (distance > 12 && speed > FLICK_PX_PER_MS);
      settle();
      if (far) close.current();
    };
    sheet.addEventListener("touchstart", onStart, { passive: true });
    sheet.addEventListener("touchmove", onMove, { passive: false });
    sheet.addEventListener("touchend", onEnd);
    sheet.addEventListener("touchcancel", settle);
    return () => {
      sheet.removeEventListener("touchstart", onStart);
      sheet.removeEventListener("touchmove", onMove);
      sheet.removeEventListener("touchend", onEnd);
      sheet.removeEventListener("touchcancel", settle);
    };
  }, [ref, active]);
}

/**
 * The one modal surface. The browser's own dialog holds the focus, makes the
 * page behind it inert, and gives the focus back when it closes.
 */
export function Sheet({ label, hideLabel = false, open, onClose, side = "bottom", actions, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Contents stay until the sheet has left the screen.
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        // The way out first, whatever controls stand before it, unless the sheet is there to be written in.
        (dialog.querySelector<HTMLElement>("[data-first-focus]") ?? closeRef.current)?.focus();
      }
      return;
    }
    if (dialog.open) dialog.close();
    let current = true;
    void Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished)).then(() => {
      if (current) setPresent(false);
    });
    return () => {
      current = false;
    };
  }, [open, present]);

  // Removed from the page while open: the browser does not return the focus.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    return () => {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body && before instanceof HTMLElement) before.focus({ preventScroll: true });
      });
    };
  }, [open]);

  usePull(ref, open && side === "bottom", onClose);

  if (!present) return null;
  return (
    <dialog
      ref={ref}
      className={`sheet sheet--${side}`}
      aria-label={label}
      onCancel={(event: SyntheticEvent) => {
        // Escape asks; the owner answers by changing `open`.
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog itself is only the backdrop: everything drawn is inside an element.
        if (event.target === event.currentTarget || (event.target as Element).closest("[data-close]")) onClose();
      }}
    >
      <div className="sheet__top">
        {hideLabel ? null : <p className="sheet__title">{label}</p>}
        <div className="sheet__actions">
          {actions}
          <button ref={closeRef} type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X aria-hidden />
          </button>
        </div>
      </div>
      <div className="sheet__body" data-scroller>
        {children}
      </div>
    </dialog>
  );
}
