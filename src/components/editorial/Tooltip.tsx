"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { floatingRoot, useAnchored } from "./useAnchored";

const FOCUSABLE =
  "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

const noSubscription = () => () => {};

interface TooltipProps {
  /** A few words. Anything a reader must press or read twice goes in a Popover. */
  content: ReactNode;
  children: ReactNode;
  className?: string;
  /** Runtime geometry, for a hover column laid over a drawing. */
  triggerStyle?: CSSProperties;
  /** Name for a trigger that holds nothing focusable of its own. */
  ariaLabel?: string;
  /** What such a trigger is: something to press, or a drawing with a reading. */
  triggerRole?: "button" | "img";
}

/**
 * The words behind a mark or an icon, at once on hover, focus, or tap.
 *
 * The control inside it receives the focus and the description. If there is
 * none, the wrapper becomes the stop. That is decided after hydration, from
 * the page itself, because a server component's child cannot be inspected
 * while rendering.
 */
export function Tooltip({ content, children, className, triggerStyle, ariaLabel, triggerRole = "button" }: TooltipProps) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const open = root !== null;
  const anchorRef = useRef<HTMLSpanElement>(null);
  const ownsFocus = useSyncExternalStore(
    noSubscription,
    () => anchorRef.current !== null && !anchorRef.current.querySelector(FOCUSABLE),
    () => false,
  );
  const tipRef = useRef<HTMLDivElement>(null);
  // A tap also sends the page a hover and a focus, so what a press means
  // depends on whether the words were showing when it began.
  const openAtPress = useRef(false);
  const tipId = useId();
  useAnchored(anchorRef, tipRef, { open, sides: ["above", "below"], align: "center" });

  const show = () => setRoot(floatingRoot(anchorRef.current));
  const hide = () => setRoot(null);

  useEffect(() => {
    if (!open) return;
    const control = anchorRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    const described = control?.getAttribute("aria-describedby");
    control?.setAttribute("aria-describedby", [described, tipId].filter(Boolean).join(" "));
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setRoot(null);
    };
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!anchorRef.current?.contains(event.target as Node)) setRoot(null);
    };
    addEventListener("keydown", onKeyDown);
    addEventListener("pointerdown", onPointerDown);
    return () => {
      removeEventListener("keydown", onKeyDown);
      removeEventListener("pointerdown", onPointerDown);
      if (described) control?.setAttribute("aria-describedby", described);
      else control?.removeAttribute("aria-describedby");
    };
  }, [open, tipId]);

  const press = (wasOpen: boolean) => (wasOpen ? hide() : show());

  return (
    <span
      ref={anchorRef}
      className={className ? `tooltip-anchor ${className}` : "tooltip-anchor"}
      style={triggerStyle}
      {...(ownsFocus
        ? {
            tabIndex: 0,
            role: triggerRole,
            "aria-label": ariaLabel,
            "aria-describedby": open ? tipId : undefined,
            onKeyDown: (event: KeyboardEvent) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              press(open);
            },
          }
        : {})}
      onPointerDown={() => (openAtPress.current = open)}
      onPointerEnter={(event) => event.pointerType === "mouse" && show()}
      onPointerLeave={(event) => event.pointerType === "mouse" && hide()}
      onFocus={show}
      onBlur={hide}
      onClick={(event) => {
        const { pointerType } = event.nativeEvent as PointerEvent;
        // A mouse opened it by arriving; its click is for the control inside.
        if (pointerType !== "mouse") press(event.detail === 0 ? open : openAtPress.current);
      }}
    >
      {children}
      {root
        ? createPortal(
            <div ref={tipRef} id={tipId} role="tooltip" className="tooltip">
              {content}
            </div>,
            root,
          )
        : null}
    </span>
  );
}

interface InfoTipProps {
  /** One sentence, for instance how Civica worked out an estimate. */
  content: ReactNode;
  /** Name of the button. */
  label?: string;
}

/** A small "i" that explains the value or label it follows. */
export function InfoTip({ content, label = "More information" }: InfoTipProps) {
  return (
    <Tooltip content={content}>
      <button type="button" className="info-tip" aria-label={label} />
    </Tooltip>
  );
}
