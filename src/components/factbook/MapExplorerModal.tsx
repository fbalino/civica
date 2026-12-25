"use client";

/**
 * MapExplorerModal — the large, focused map view opened from the masthead.
 * Defaults to the free Civica 2D map; a 2D·3D SegmentedControl swaps in the
 * Mapbox 3D/globe view on demand (only when a Mapbox token is configured, and
 * only mounted while 3D is selected). A full Sheet.
 */
import dynamic from "next/dynamic";
import { useState } from "react";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { CountryMap } from "./CountryMap";
import { isPmtilesEnabled } from "@/lib/map/civica-map-style";
import type { CountryBounds } from "@/lib/data/country-bounds";
import "./country-map.css";
import { Sheet } from "@/components/editorial/Sheet";

const Country3DView = dynamic(
  () => import("./Country3DView").then((m) => m.Country3DView),
  { ssr: false },
);

interface MapExplorerModalProps {
  bounds: CountryBounds;
  countryName: string;
  mapboxAvailable: boolean;
  onClose: () => void;
}

type Mode = "2d" | "3d";

export function MapExplorerModal({
  bounds,
  countryName,
  mapboxAvailable,
  onClose,
}: MapExplorerModalProps) {
  const [mode, setMode] = useState<Mode>("2d");

  const options = [
    { value: "2d" as const, label: "2D map" },
    { value: "3d" as const, label: "3D · Globe" },
  ];

  return (
    <Sheet
      label={`Map of ${countryName}`}
      side="full"
      open
      onClose={onClose}
      actions={
        mapboxAvailable ? <SegmentedControl<Mode> value={mode} options={options} onChange={setMode} ariaLabel="Map view mode" /> : null
      }
    >
      <div className="map-explorer-body">
        {mode === "3d" && mapboxAvailable ? (
          <Country3DView bounds={bounds} countryName={countryName} />
        ) : (
          <CountryMap
            bounds={bounds}
            countryName={countryName}
          />
        )}
      </div>

      <div className="map-explorer-foot">
        {mode === "3d"
          ? "3D terrain & buildings · Mapbox. Drag to pan, right-drag to rotate."
          : isPmtilesEnabled()
            ? "Civica map · OpenStreetMap data via Protomaps. Drag to pan, scroll to zoom."
            : "Civica map · OpenStreetMap data via OpenFreeMap. Drag to pan, scroll to zoom."}
      </div>
    </Sheet>
  );
}
