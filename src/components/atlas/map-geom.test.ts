import assert from "node:assert/strict";
import test from "node:test";
import { feature } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import {
  MAP_W,
  geomBBoxArea,
  geomCentroid,
  geomFocusBounds,
  geomToPath,
  proj,
} from "./map-geom";

type TopologyInput = Parameters<typeof feature>[0];

function getFeatureGeometry(numericId: string) {
  const topology = worldAtlas as unknown as TopologyInput;
  const fc = feature(topology, topology.objects.countries);
  if (fc.type !== "FeatureCollection") {
    throw new Error("Expected FeatureCollection");
  }
  const match = fc.features.find(
    (f) => String(f.id).padStart(3, "0") === numericId,
  );
  if (!match) {
    throw new Error(`Missing country feature ${numericId}`);
  }
  return match.geometry as Parameters<typeof geomToPath>[0];
}

test("geomCentroid places antimeridian-crossing Fiji near 178E rather than prime meridian", () => {
  const fji = getFeatureGeometry("242");
  const [cx, cy] = geomCentroid(fji, "fji");
  const [expectedEastMinX] = proj(174, 0);
  const [, northBoundY] = proj(0, -12);
  const [, southBoundY] = proj(0, -22);

  assert.ok(
    cx > expectedEastMinX,
    `Expected Fiji centroid x (${cx}) east of 174E (${expectedEastMinX})`,
  );
  assert.ok(cy > northBoundY && cy < southBoundY);
});

test("geomFocusBounds isolates primary contiguous landmass for antimeridian countries", () => {
  for (const numericId of ["242", "643", "840"]) {
    const geom = getFeatureGeometry(numericId);
    const bounds = geomFocusBounds(geom);
    assert.ok(bounds, `Expected focusBounds for ${numericId}`);
    assert.ok(
      bounds.width < MAP_W * 0.5,
      `Expected ${numericId} focus width (${bounds.width}) < half world width`,
    );
    assert.ok(bounds.height > 0);
  }
});

test("geomBBoxArea returns finite unwrapped area across antimeridian", () => {
  const fji = getFeatureGeometry("242");
  const area = geomBBoxArea(fji);
  assert.ok(Number.isFinite(area) && area > 0 && area < 100);
});

test("geomToPath splits antimeridian polygons into closed slabs with no diagonal wrap chord", () => {
  for (const numericId of ["643", "242"]) {
    const geom = getFeatureGeometry(numericId);
    const d = geomToPath(geom);
    const subpaths = d.split("Z").filter(Boolean);
    assert.ok(subpaths.length > 0, `Expected subpaths for ${numericId}`);
    for (const sub of subpaths) {
      const coords = Array.from(sub.matchAll(/[ML](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)).map(
        (m) => [Number(m[1]), Number(m[2])] as const,
      );
      assert.ok(coords.length >= 3, `Expected closed ring >=3 pts for ${numericId}`);
      for (let i = 0; i < coords.length; i++) {
        const a = coords[i];
        const b = coords[(i + 1) % coords.length];
        const dx = Math.abs(b[0] - a[0]);
        assert.ok(
          dx < MAP_W * 0.5,
          `Unexpected antimeridian chord dx=${dx.toFixed(1)} in ${numericId} between (${a}) and (${b})`,
        );
      }
    }
  }
});
