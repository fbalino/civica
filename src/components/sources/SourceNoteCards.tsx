"use client";

import { useCallback, useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/editorial/Button";
import {
  markPopoverClosed,
  POPOVER_TIMING,
  popoverRestTime,
  PopoverSurface,
  type PopoverMode,
} from "@/components/editorial/Popover";
import { floatingRoot } from "@/components/editorial/useAnchored";

const TRIGGER = '.source-mark a[href^="#"], .source-line a[href^="#"]';

interface ParsedPublisher {
  kind: "publisher";
  id: string;
  mark: string;
  name: string;
  edition: string;
  termsText: string;
  termsHref: string | null;
  stateText: string;
  stateClass: string | null;
  publisherUrl: string | null;
}

interface ParsedCalculation {
  kind: "calculation";
  id: string;
  mark: string;
  text: string;
}

type ParsedNote = ParsedPublisher | ParsedCalculation;

interface ActiveCard {
  anchor: HTMLAnchorElement;
  root: HTMLElement;
  mode: Exclude<PopoverMode, "closed">;
  note: ParsedNote;
  focusCard: boolean;
}

interface ReturnPoint {
  target: HTMLElement;
  trigger: HTMLAnchorElement;
}

/** Guard so a page with several SourceNotes demos registers only one listener set. */
let activeOwner: symbol | null = null;

function readNoteFromDom(id: string): ParsedNote | null {
  if (!id) return null;
  const entry = document.getElementById(id);
  if (!entry || !entry.closest(".source-notes")) return null;
  const mark = entry.querySelector(".source-notes__mark")?.textContent?.trim() ?? "";
  if (entry.dataset.noteKind === "calculation" || entry.closest(".source-notes__calculations")) {
    const text =
      entry.querySelector('[data-note-part="text"]')?.textContent?.trim() ??
      entry.querySelector("span:not(.source-notes__mark)")?.textContent?.trim() ??
      "";
    if (!text) return null;
    return { kind: "calculation", id, mark, text };
  }
  const name = entry.querySelector("b")?.textContent?.trim() ?? "";
  if (!name) return null;
  const edition = entry.querySelector(".source-notes__edition")?.textContent?.trim() ?? "";
  const terms = entry.querySelector<HTMLAnchorElement>('[data-note-part="terms"]');
  const state = entry.querySelector(".source-notes__state");
  const publisherLink = entry.querySelector<HTMLAnchorElement>('[data-note-part="link"]');
  return {
    kind: "publisher",
    id,
    mark,
    name,
    edition,
    termsText: terms?.textContent?.trim() ?? "",
    termsHref: terms?.getAttribute("href") ?? null,
    stateText: state?.textContent?.trim() ?? "",
    stateClass: state?.querySelector("i")?.className ?? null,
    publisherUrl: publisherLink?.getAttribute("href") ?? null,
  };
}

/** Open every closed ancestor `<details>` (e.g. PhoneFold or a folded section) so the element is reachable. */
function revealElement(element: HTMLElement) {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement && !parent.open) parent.open = true;
  }
}

function reducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * One small client island mounted by `SourceNotes`. It reads each source or
 * calculation entry from the list at the foot of the page and opens it beside
 * any `.source-mark` or `.source-line` link on hover, click, tap, or keyboard,
 * without duplicating note text onto every mark.
 */
export function SourceNoteCards() {
  const [active, setActive] = useState<ActiveCard | null>(null);
  const [returnPoint, setReturnPoint] = useState<ReturnPoint | null>(null);
  const cardId = useId();
  const activeRef = useRef<ActiveCard | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lingerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const armedLink = useRef<HTMLAnchorElement | null>(null);

  const openCard = useCallback((next: Omit<ActiveCard, "root">) => {
    anchorRef.current = next.anchor;
    const card: ActiveCard = { ...next, root: floatingRoot(next.anchor) };
    activeRef.current = card;
    setActive(card);
  }, []);

  const clearTimers = useCallback(() => {
    clearTimeout(hoverTimer.current);
    clearTimeout(lingerTimer.current);
  }, []);

  const close = useCallback(
    (returnFocus = true) => {
      clearTimers();
      armedLink.current = null;
      const previous = activeRef.current;
      if (!previous) return;
      activeRef.current = null;
      anchorRef.current = null;
      setActive(null);
      markPopoverClosed();
      if (returnFocus) previous.anchor.focus({ preventScroll: true });
    },
    [clearTimers],
  );

  const pin = useCallback(() => {
    clearTimers();
    setActive((current) => {
      if (!current || current.mode !== "hovered") return current;
      const next: ActiveCard = { ...current, mode: "pinned" };
      activeRef.current = next;
      return next;
    });
  }, [clearTimers]);

  const clearFocusCard = useCallback(() => {
    setActive((current) => {
      if (!current || !current.focusCard) return current;
      const next: ActiveCard = { ...current, focusCard: false };
      activeRef.current = next;
      return next;
    });
  }, []);

  const linger = useCallback(() => {
    if (activeRef.current?.mode === "hovered") {
      clearTimeout(lingerTimer.current);
      lingerTimer.current = setTimeout(() => close(false), POPOVER_TIMING.LINGER_MS);
    }
  }, [close]);

  // Keep aria-haspopup / aria-expanded / aria-controls in sync on all matching triggers.
  useEffect(() => {
    const syncTriggers = () => {
      const current = activeRef.current;
      for (const link of document.querySelectorAll<HTMLAnchorElement>(TRIGGER)) {
        const id = link.getAttribute("href")?.slice(1) ?? "";
        if (!id || !document.getElementById(id)?.closest(".source-notes")) continue;
        link.setAttribute("aria-haspopup", "dialog");
        const isOpen = current?.anchor === link;
        link.setAttribute("aria-expanded", isOpen ? "true" : "false");
        if (isOpen && (current.mode === "hovered" || current.mode === "pinned")) {
          link.setAttribute("aria-controls", cardId);
        } else {
          link.removeAttribute("aria-controls");
        }
      }
    };
    syncTriggers();
  }, [active, cardId]);

  useEffect(() => {
    const token = Symbol("source-note-cards");
    if (activeOwner !== null) return;
    activeOwner = token;

    const enhanceAll = () => {
      for (const link of document.querySelectorAll<HTMLAnchorElement>(TRIGGER)) {
        const id = link.getAttribute("href")?.slice(1) ?? "";
        if (!id || !document.getElementById(id)?.closest(".source-notes")) continue;
        if (!link.hasAttribute("aria-haspopup")) {
          link.setAttribute("aria-haspopup", "dialog");
          link.setAttribute("aria-expanded", "false");
        }
      }
    };
    enhanceAll();
    const observer = new MutationObserver(enhanceAll);
    observer.observe(document.body, { childList: true, subtree: true });

    const noteFor = (link: HTMLAnchorElement): ParsedNote | null => {
      const id = link.getAttribute("href")?.slice(1) ?? "";
      return readNoteFromDom(id);
    };

    const onClick = (event: globalThis.MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>(TRIGGER);
      if (!link) return;
      const note = noteFor(link);
      if (!note) return;
      event.preventDefault();
      clearTimers();
      armedLink.current = null;
      const current = activeRef.current;
      if (current?.anchor === link && current.mode === "pinned") {
        close(false);
        return;
      }
      if (matchMedia(POPOVER_TIMING.PHONE).matches) {
        openCard({ anchor: link, mode: "sheet", note, focusCard: false });
        return;
      }
      openCard({ anchor: link, mode: "pinned", note, focusCard: event.detail === 0 });
    };

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>(TRIGGER);
      if (!link) return;
      if (event.key === " ") {
        if (!noteFor(link)) return;
        event.preventDefault();
        link.click();
      } else if (event.key === "Tab" && !event.shiftKey) {
        const current = activeRef.current;
        if (current?.anchor === link && (current.mode === "hovered" || current.mode === "pinned")) {
          event.preventDefault();
          clearTimers();
          openCard({ anchor: current.anchor, mode: "pinned", note: current.note, focusCard: true });
        }
      }
    };

    const onPointerMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "mouse" || (!event.movementX && !event.movementY)) return;
      if (matchMedia(POPOVER_TIMING.PHONE).matches) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>(TRIGGER);
      if (!link) return;
      const current = activeRef.current;
      if (current?.mode === "pinned" || current?.mode === "sheet") return;
      if (current?.anchor === link && current.mode === "hovered") {
        clearTimeout(lingerTimer.current);
        return;
      }
      if (armedLink.current === link) return;
      const note = noteFor(link);
      if (!note) return;
      clearTimers();
      armedLink.current = link;
      const delay = current?.mode === "hovered" ? POPOVER_TIMING.WARM_MS : popoverRestTime();
      hoverTimer.current = setTimeout(() => {
        armedLink.current = null;
        openCard({ anchor: link, mode: "hovered", note, focusCard: false });
      }, delay);
    };

    const onPointerOut = (event: globalThis.PointerEvent) => {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>(TRIGGER);
      if (!link) return;
      if (event.relatedTarget instanceof Node && link.contains(event.relatedTarget)) return;
      if (armedLink.current === link) {
        clearTimeout(hoverTimer.current);
        armedLink.current = null;
      }
      if (activeRef.current?.mode === "hovered" && activeRef.current.anchor === link) {
        linger();
      }
    };

    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerout", onPointerOut);

    return () => {
      clearTimers();
      observer.disconnect();
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerout", onPointerOut);
      if (activeOwner === token) activeOwner = null;
    };
  }, [clearTimers, close, linger, openCard]);

  const goToAllSources = (event: MouseEvent<HTMLAnchorElement>) => {
    const current = activeRef.current;
    if (!current) return;
    const target = document.getElementById(current.note.id);
    if (!target) return;
    event.preventDefault();
    const trigger = current.anchor;
    close(false);
    revealElement(target);
    setReturnPoint({ target, trigger });
    // Update the fragment so :target highlights the note and browser Back works too.
    if (location.hash !== `#${current.note.id}`) {
      history.pushState(null, "", `#${current.note.id}`);
    }
    target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  };

  const goBack = () => {
    if (!returnPoint) return;
    const { trigger, target } = returnPoint;
    setReturnPoint(null);
    target.removeAttribute("tabindex");
    if (location.hash) {
      history.replaceState(null, "", `${location.pathname}${location.search}`);
    }
    revealElement(trigger);
    trigger.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
    trigger.focus({ preventScroll: true });
  };

  return (
    <>
      <PopoverSurface
        label={active ? (active.note.kind === "publisher" ? active.note.name : "Worked out by Civica") : ""}
        anchorRef={anchorRef}
        root={active?.root ?? null}
        mode={active?.mode ?? "closed"}
        cardId={cardId}
        focusCard={active?.focusCard ?? false}
        onFocusHandled={clearFocusCard}
        onPin={pin}
        onClose={close}
        onPointerEnter={() => clearTimeout(lingerTimer.current)}
        onPointerLeave={linger}
      >
        {active?.note.kind === "publisher" ? (
          <div className="source-note-card">
            {active.note.edition ? <p className="source-note-card__edition">{active.note.edition}</p> : null}
            {active.note.stateText || active.note.termsText ? (
              <p className="source-note-card__meta">
                {active.note.stateText ? (
                  <span className="source-notes__state">
                    {active.note.stateClass ? <i className={active.note.stateClass} aria-hidden="true" /> : null} {active.note.stateText}
                  </span>
                ) : null}
                {active.note.termsText && active.note.termsHref ? (
                  <a href={active.note.termsHref}>{active.note.termsText}</a>
                ) : null}
              </p>
            ) : null}
            <div className="source-note-card__links">
              {active.note.publisherUrl ? (
                <a href={active.note.publisherUrl} rel="external noreferrer" target="_blank">
                  Publisher’s page
                </a>
              ) : null}
              <a href={`#${active.note.id}`} onClick={goToAllSources}>
                See all sources
              </a>
            </div>
          </div>
        ) : active?.note.kind === "calculation" ? (
          <div className="source-note-card">
            <p>{active.note.text}</p>
            <div className="source-note-card__links">
              <a href={`#${active.note.id}`} onClick={goToAllSources}>
                See all sources
              </a>
            </div>
          </div>
        ) : null}
      </PopoverSurface>
      {returnPoint && returnPoint.target.isConnected
        ? createPortal(
            <div className="source-notes__return">
              <Button variant="text" size="sm" onClick={goBack}>
                Back to where you were
              </Button>
            </div>,
            returnPoint.target,
          )
        : null}
    </>
  );
}
