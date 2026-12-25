"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "./lightbox.css";

export interface LightboxImage {
  src: string;
  alt: string;
  caption: string;
}

interface FactbookLightboxProps {
  open: boolean;
  mode: "map" | "photos";
  images: LightboxImage[];
  initialIndex?: number;
  onClose: () => void;
}

// Lightbox-specific overlay chrome. The dialog renders on top of a
// near-black scrim regardless of the page theme, so these anchor on
// absolute white + black. The literals live in the :root token-definition
// block in styles/tokens.css (--color-overlay-*); we only reference the vars here.
const OVERLAY_BG = "var(--color-overlay-bg)";
const OVERLAY_FG = "var(--color-overlay-fg)";
const OVERLAY_CAPTION_BG = "var(--color-overlay-caption-bg)";
const OVERLAY_BORDER_FG = "var(--color-overlay-border)";

export function FactbookLightbox({
  open,
  mode,
  images,
  initialIndex = 0,
  onClose,
}: FactbookLightboxProps) {
  if (!open) return null;

  return (
    <FactbookLightboxDialog
      key={initialIndex}
      mode={mode}
      images={images}
      initialIndex={initialIndex}
      onClose={onClose}
    />
  );
}

function FactbookLightboxDialog({
  mode,
  images,
  initialIndex = 0,
  onClose,
}: Omit<FactbookLightboxProps, "open">) {
  const [idx, setIdx] = useState(initialIndex);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const next = useCallback(
    (delta: number) => {
      if (images.length === 0) return;
      setIdx((i) => (i + delta + images.length) % images.length);
    },
    [images.length]
  );

  // Keyboard nav + focus management.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (images.length > 1) {
        if (e.key === "ArrowRight") next(1);
        else if (e.key === "ArrowLeft") next(-1);
      }
      if (e.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusable = dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [images.length, next, onClose]);

  // Preserve the control that launched the dialog. A lightbox is shared by
  // both map and photo tiles, so restore here rather than depending on every
  // caller to remember the accessibility contract.
  useEffect(() => {
    const activeElement = document.activeElement;
    returnFocusRef.current =
      activeElement instanceof HTMLElement ? activeElement : null;
    requestAnimationFrame(() => closeBtnRef.current?.focus());

    return () => {
      const returnFocus = returnFocusRef.current;
      requestAnimationFrame(() => {
        if (returnFocus?.isConnected) returnFocus.focus();
      });
    };
  }, []);

  // Lock body scroll while open.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const current = images[idx];
  if (!current) return null;
  const hasMultipleImages = images.length > 1;
  const itemLabel = mode === "map" ? "Map" : "Photo";

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={mode === "map" ? "Country map" : "Photo gallery"}
      className="factbook-lightbox"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        background: OVERLAY_BG,
        zIndex: "var(--z-modal)",
      }}
    >
      <button
        ref={closeBtnRef}
        type="button"
        aria-label="Close"
        className="factbook-lightbox__btn factbook-lightbox__btn--close"
        onClick={onClose}
        style={{
          color: OVERLAY_FG,
          borderColor: OVERLAY_BORDER_FG,
        }}
      >
        ×
      </button>
      {hasMultipleImages && (
        <>
          <button
            type="button"
            aria-label="Previous"
            className="factbook-lightbox__btn factbook-lightbox__btn--prev"
            onClick={() => next(-1)}
            style={{
              color: OVERLAY_FG,
              borderColor: OVERLAY_BORDER_FG,
            }}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next"
            className="factbook-lightbox__btn factbook-lightbox__btn--next"
            onClick={() => next(1)}
            style={{
              color: OVERLAY_FG,
              borderColor: OVERLAY_BORDER_FG,
            }}
          >
            ›
          </button>
        </>
      )}
      <img
        src={current.src}
        alt={current.alt}
        className="factbook-lightbox__image"
        // Decorative: `current.caption` renders in the visible caption block
        // immediately below (same text as the source `alt`, always "" as of
        // EXP-023), so the image itself is hidden from the accessibility
        // tree to avoid announcing that sentence twice.
        aria-hidden="true"
        style={{
          borderColor: OVERLAY_BORDER_FG,
        }}
      />
      <div
        className={`factbook-lightbox__caption${
          hasMultipleImages ? " has-thumbs" : ""
        }`}
        style={{
          color: OVERLAY_FG,
          background: OVERLAY_CAPTION_BG,
          borderColor: OVERLAY_BORDER_FG,
        }}
      >
        {current.caption}
      </div>
      {hasMultipleImages && (
        <div className="factbook-lightbox__thumbs">
          {images.map((img, i) => (
            <button
              key={img.src}
              type="button"
              className={`factbook-lightbox__thumb${
                i === idx ? " is-active" : ""
              }`}
              onClick={() => setIdx(i)}
              aria-label={`${itemLabel} ${i + 1}`}
              style={{
                borderColor: i === idx ? OVERLAY_FG : "transparent",
              }}
            >
              <img
                src={img.src}
                alt=""
                aria-hidden="true"
                className="factbook-lightbox__thumb-img"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
