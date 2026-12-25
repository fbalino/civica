"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ExternalLink } from "lucide-react";

import { Chip } from "@/components/editorial/Pill";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import "./jurisdiction-status.css";

function tone(
  type: JurisdictionStatusPresentation["type"],
): "blue" | "sage" | "sand" | "rose" | "neutral" {
  switch (type) {
    case "sovereign_state":
      return "blue";
    case "associated_state":
      return "sage";
    case "dependency_or_territory":
      return "sand";
    case "disputed_or_limited_recognition":
      return "rose";
    case "aggregate_or_special_area":
      return "neutral";
  }
}

interface PortalPosition {
  top: number;
  left: number;
  origin: string;
}

const VIEWPORT_MARGIN = 12;
const PANEL_OFFSET = 8;

function computePanelPosition(
  triggerRect: DOMRect,
  panelW: number,
  panelH: number,
  vw: number,
  vh: number,
): PortalPosition {
  let left = triggerRect.left;
  if (left + panelW > vw - VIEWPORT_MARGIN) {
    left = vw - panelW - VIEWPORT_MARGIN;
  }
  if (left < VIEWPORT_MARGIN) {
    left = VIEWPORT_MARGIN;
  }

  let top = triggerRect.bottom + PANEL_OFFSET;
  let flipped = false;
  if (top + panelH > vh - VIEWPORT_MARGIN) {
    const above = triggerRect.top - panelH - PANEL_OFFSET;
    if (above >= VIEWPORT_MARGIN) {
      top = above;
      flipped = true;
    } else {
      top = Math.max(VIEWPORT_MARGIN, vh - panelH - VIEWPORT_MARGIN);
    }
  }

  const originX = Math.max(
    0,
    Math.min(panelW, triggerRect.left + triggerRect.width / 2 - left),
  );
  const origin = `${Math.round(originX)}px ${flipped ? "bottom" : "top"}`;

  return { top, left, origin };
}

export function JurisdictionStatusDisclosure({
  status,
  placement = "surface",
}: {
  status: JurisdictionStatusPresentation;
  placement?: "surface" | "hero";
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PortalPosition>({
    top: -9999,
    left: -9999,
    origin: "top left",
  });
  const [positioned, setPositioned] = useState(false);

  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    setPositioned(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        if (triggerRef.current?.isConnected) {
          triggerRef.current.focus();
        }
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const trigger = triggerRef.current;
      const panel = panelRef.current;
      if (!trigger || !panel) return;
      const triggerRect = trigger.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      setPosition(
        computePanelPosition(
          triggerRect,
          panelRect.width || 360,
          panelRect.height || 180,
          window.innerWidth,
          window.innerHeight,
        ),
      );
      setPositioned(true);
    };
    update();
    const raf = requestAnimationFrame(update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      panelRef.current?.focus({ preventScroll: true });
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      close(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, close]);

  const portalRoot = typeof document === "undefined" ? null : document.body;

  return (
    <span
      className={`jurisdiction-status-disclosure jurisdiction-status-disclosure--${placement}`}
    >
      <button
        ref={triggerRef}
        type="button"
        className="jurisdiction-status-disclosure__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        <Chip variant={tone(status.type)}>{status.label}</Chip>
        <span className="jurisdiction-status-disclosure__hint">
          Scope &amp; sources
        </span>
      </button>

      {portalRoot && open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              tabIndex={-1}
              aria-label={`${status.label} scope and sources`}
              data-positioned={positioned ? "true" : "false"}
              className="jurisdiction-status-disclosure__panel"
              style={{
                top: position.top,
                left: position.left,
                transformOrigin: position.origin,
              }}
            >
              <p>{status.note}</p>
              {status.administeringJurisdictionIso3 ? (
                <p>
                  Administering relationship:{" "}
                  <strong>{status.administeringJurisdictionIso3}</strong>
                </p>
              ) : null}
              <p className="jurisdiction-status-disclosure__meta">
                Reviewed {status.reviewedAt} under {status.version}.{" "}
                {status.includeInSovereignStateCounts
                  ? "Included in Civica sovereign-state totals."
                  : "Excluded from Civica sovereign-state totals."}
              </p>
              <ul>
                {status.sources.map((source) => (
                  <li key={source.id}>
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.label}
                      <ExternalLink aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>,
            portalRoot,
          )
        : null}
    </span>
  );
}
