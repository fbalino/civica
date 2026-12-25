"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";

import { Button } from "@/components/editorial/Button";
import { FactbookLightbox, type LightboxImage } from "@/components/factbook/FactbookLightbox";
import type { CountryBounds } from "@/lib/data/country-bounds";

const MapExplorerModal = dynamic(() => import("@/components/factbook/MapExplorerModal").then((module) => module.MapExplorerModal), { ssr: false });

/**
 * Opens a country's interactive map and its photographs over the page. With no
 * bounds for the map, its still maps open instead.
 */
export function CountryPictures({ name, bounds, mapImages, photos, has3D }: {
  name: string;
  bounds: CountryBounds | null;
  mapImages: readonly LightboxImage[];
  photos: readonly LightboxImage[];
  /** The map has a third dimension only where its provider is configured. */
  has3D: boolean;
}) {
  // The kind stays while the gallery closes, so its last picture is not swapped on the way out.
  const [gallery, setGallery] = useState<{ kind: "map" | "photos"; open: boolean }>({ kind: "photos", open: false });
  const [exploring, setExploring] = useState(false);
  const exploreRef = useRef<HTMLButtonElement>(null);
  const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
  const closeMap = () => {
    setExploring(false);
    requestAnimationFrame(() => exploreRef.current?.focus());
  };
  return (
    <>
      <span className="country-record__opens">
        {bounds ? (
          <Button ref={exploreRef} variant="text" size="sm" aria-label={`Explore the interactive map of ${name}`} onClick={() => setExploring(true)}>
            Interactive map
          </Button>
        ) : mapImages.length > 0 ? (
          <Button variant="text" size="sm" aria-label={`Open ${counted(mapImages.length, "map")}`} onClick={() => setGallery({ kind: "map", open: true })}>
            {counted(mapImages.length, "map")}
          </Button>
        ) : null}
        {photos.length > 0 ? (
          <Button variant="text" size="sm" aria-label={`Open ${counted(photos.length, "photo")}`} onClick={() => setGallery({ kind: "photos", open: true })}>
            {counted(photos.length, "photo")}
          </Button>
        ) : null}
      </span>
      {bounds && exploring ? <MapExplorerModal bounds={bounds} countryName={name} mapboxAvailable={has3D} onClose={closeMap} /> : null}
      <FactbookLightbox open={gallery.open} mode={gallery.kind} images={[...(gallery.kind === "map" ? mapImages : photos)]} initialIndex={0} onClose={() => setGallery(({ kind }) => ({ kind, open: false }))} />
    </>
  );
}
