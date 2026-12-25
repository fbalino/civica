"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { Sheet } from "@/components/editorial/Sheet";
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

/** The picture at the size of the window, with its caption under it. Arrow keys go through several. */
export function FactbookLightbox({ open, mode, images, initialIndex = 0, onClose }: FactbookLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [opened, setOpened] = useState(open);
  // Each opening starts from the picture that was pressed.
  if (open !== opened) {
    setOpened(open);
    if (open) setIndex(initialIndex);
  }
  const several = images.length > 1;
  const current = images[index];

  useEffect(() => {
    if (!open || !several) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) setIndex((at) => (at + step + images.length) % images.length);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, several, images.length]);

  if (!current) return null;
  const noun = mode === "map" ? "Map" : "Photo";
  const step = (by: number) => setIndex((index + by + images.length) % images.length);
  return (
    <Sheet
      label={mode === "map" ? "Country map" : "Photo gallery"}
      side="full"
      open={open}
      onClose={onClose}
      actions={
        several ? (
          <>
            <span className="factbook-lightbox__count">
              {noun} {index + 1} of {images.length}
            </span>
            <button type="button" className="icon-button" aria-label={`Previous ${noun.toLowerCase()}`} onClick={() => step(-1)}>
              <ChevronLeft aria-hidden />
            </button>
            <button type="button" className="icon-button" aria-label={`Next ${noun.toLowerCase()}`} onClick={() => step(1)}>
              <ChevronRight aria-hidden />
            </button>
          </>
        ) : null
      }
    >
      <figure className="factbook-lightbox">
        {/* The caption says what the picture shows, so the picture is not announced twice. */}
        <img src={current.src} alt={current.alt} aria-hidden="true" />
        <figcaption>{current.caption}</figcaption>
      </figure>
    </Sheet>
  );
}
