"use client";

import { useMemo } from "react";
import { feature } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import { WORLD_PATHS } from "./world-paths";
import {
  type MapPath,
  geomBBoxArea,
  geomCentroid,
  geomFocusBounds,
  geomToPath,
} from "./map-geom";

export function buildBundledMapPaths<C extends { id: string }>(
  countries: readonly C[],
  neIdToOurs: Record<string, string>,
): MapPath<C>[] {
  const topology = worldAtlas as unknown as Parameters<typeof feature>[0];
  const geo = feature(topology, topology.objects.countries);
  if (geo.type !== "FeatureCollection") {
    throw new Error("Expected countries to convert to a feature collection");
  }

  return geo.features.map((f) => {
    const geometry = f.geometry as Parameters<typeof geomToPath>[0];
    const neId = String(f.id).padStart(3, "0");
    const ourId = neIdToOurs[neId] || null;
    const country = ourId
      ? countries.find((candidate) => candidate.id === ourId) || null
      : null;
    return {
      d: geomToPath(geometry),
      id: ourId,
      country,
      neId,
      centroid: geomCentroid(geometry, ourId),
      area: geomBBoxArea(geometry),
      focusBounds: geomFocusBounds(geometry),
    };
  });
}

export function buildFallbackMapPaths<C extends { id: string }>(
  countries: readonly C[],
): MapPath<C>[] {
  return Object.entries(WORLD_PATHS).map(([id, data]) => ({
    d: data.d,
    id,
    country: countries.find((candidate) => candidate.id === id) || null,
    neId: "",
    centroid: data.label,
    area: 1000,
    focusBounds: null,
  }));
}

/**
 * Converts the bundled world-atlas TopoJSON to SVG paths synchronously using our
 * Equirectangular helpers in map-geom.ts, linking each path to a country by
 * NE_ID lookup. Falls back to curated WORLD_PATHS if bundled conversion throws.
 */
export function useMapPaths<C extends { id: string }>(
  countries: readonly C[],
  neIdToOurs: Record<string, string>,
): { mapPaths: MapPath<C>[]; mapLoaded: boolean } {
  return useMemo(() => {
    try {
      return {
        mapPaths: buildBundledMapPaths(countries, neIdToOurs),
        mapLoaded: true,
      };
    } catch {
      return {
        mapPaths: buildFallbackMapPaths(countries),
        mapLoaded: true,
      };
    }
  }, [countries, neIdToOurs]);
}
