"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { RotateCcw } from "lucide-react";
import { useReducedMotion } from "motion/react";
import Link from "next/link";
import type { Country } from "./data";
import { type MapPath, MAP_W, MAP_H } from "./map-geom";
import { CountryFlag } from "@/components/CountryFlag";
import { CountryHoverCard } from "@/components/v2/CountryHoverCard";
import { Button } from "@/components/editorial/Button";
import { Chip } from "@/components/editorial/Pill";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { Tooltip } from "@/components/editorial/Tooltip";
import { SourceDot } from "@/components/SourceDot";
import { atlasIdToSlug } from "@/lib/atlas/ids";
import { countryHeroArtUrls } from "@/lib/data/country-hero-art";
import type { AtlasLayerSource, AtlasLayerValues } from "@/lib/atlas/load-atlas-data";
import {
  type AtlasLayerKey,
  ATLAS_LAYER_DESCRIPTION,
  ATLAS_LAYER_MISSINGNESS,
  ATLAS_LAYER_OPTIONS,
  ATLAS_LAYER_TITLE,
  NO_DATA_FILL,
  NO_DATA_LABEL,
  fillForLayer,
  legendFor,
  tooltipValueForLayer,
} from "@/lib/atlas/map-layers";

/* ----------------------------------------------------------------
 * Choropleth layer switcher (Wave 6)
 *
 * The map colors every country by one publisher-native categorical layer.
 * The active `layer` is controlled by the parent (URL `?layer=`);
 * all color-token + legend + tooltip logic lives in
 * `src/lib/atlas/map-layers.ts` so it stays in one documented place.
 * ---------------------------------------------------------------- */

export interface AtlasWorldMapHandle {
  flyTo: (id: string) => void;
  reset: () => void;
}

export interface AtlasWorldMapProps {
  countries: Country[];
  mapPaths: MapPath[];
  mapLoaded: boolean;
  /** IDs matching the current search/region/gov filter. Non-matching countries render at opacity 0.25. */
  filteredCountryIds: string[];
  /** Per-iso3 (lower-case) data-layer values fetched server-side — no client DB access. */
  layerData: Record<string, AtlasLayerValues>;
  /** Source and vintage retained for each source-native map layer. */
  layerSources: Record<AtlasLayerKey, AtlasLayerSource>;
  /** The active choropleth layer (owned by the parent; synced to `?layer=`). */
  layer: AtlasLayerKey;
  /** Switch the active layer (parent updates state + URL). */
  onLayerChange: (layer: AtlasLayerKey) => void;
  /** Country IDs pinned for compare (up to 2). Shows the compare banner. */
  pinned: string[];
  /** Country selection is owned by the parent and shared with its accessible controls. */
  onCountrySelect: (country: Country) => void;
  /** The current selection, shown consistently on the map and in the control panel. */
  selectedCountryId: string | null;
  /** Whether the currently selected country can be added to compare. */
  canAddSelectedCountry?: boolean;
  /** Pin the active selection for comparison. */
  onAddSelectedCountry?: () => void;
  /** Clear the active map selection. */
  onClearSelection?: () => void;
  /** Remove the pinned country at index i. */
  onUnpinAt: (index: number) => void;
  /** Transition into the compare view with the two pinned countries. */
  onOpenCompare: () => void;
}

export const AtlasWorldMap = forwardRef<AtlasWorldMapHandle, AtlasWorldMapProps>(
  function AtlasWorldMap(
    {
      countries,
      mapPaths,
      mapLoaded,
      filteredCountryIds,
      layerData,
      layerSources,
      layer,
      onLayerChange,
      pinned,
      onCountrySelect,
      selectedCountryId,
      canAddSelectedCountry = false,
      onAddSelectedCountry,
      onClearSelection,
      onUnpinAt,
      onOpenCompare,
    },
    ref,
  ) {
    const svgRef = useRef<SVGSVGElement>(null);
    const contentRef = useRef<SVGGElement>(null);
    const labelsRef = useRef<SVGGElement>(null);
    const hoverCardRef = useRef<HTMLDivElement>(null);
    const transformRef = useRef({ k: 1, x: 0, y: 0 });
    const animationFrameRef = useRef<number | null>(null);
    const dragRef = useRef({
      dragging: false,
      moved: false, // true once the pointer travels past the click threshold
      startX: 0,
      startY: 0,
      originX: 0,
      originY: 0,
    });
    const touchRef = useRef({ lastDist: 0, lastX: 0, lastY: 0, touches: 0 });

    const [hoverCard, setHoverCard] = useState<{
      country: Country;
      x: number;
      y: number;
    } | null>(null);
    const [canHover, setCanHover] = useState(false);
    const reduceMotion = useReducedMotion();

    // Measure the rendered hover card directly on the DOM node before paint so
    // tall cards (e.g. Australia, Burma, Brazil, Mexico) flip above the cursor
    // or clamp cleanly inside the viewport without extra React re-renders.
    useLayoutEffect(() => {
      const el = hoverCardRef.current;
      if (!canHover || !hoverCard || !el) return;
      const margin = 12;
      const offset = 14;
      const rect = el.getBoundingClientRect();
      const cardW = rect.width > 0 ? rect.width : 360;
      const cardH = rect.height > 0 ? rect.height : 420;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const cursorX = hoverCard.x - offset;
      const cursorY = hoverCard.y - offset;

      let left = hoverCard.x;
      if (left + cardW > vw - margin) {
        const flipLeft = cursorX - cardW - offset;
        left = flipLeft >= margin ? flipLeft : Math.max(margin, vw - cardW - margin);
      }
      if (left < margin) left = margin;

      let top = hoverCard.y;
      if (top + cardH > vh - margin) {
        const flipAbove = cursorY - cardH - offset;
        top = flipAbove >= margin ? flipAbove : Math.max(margin, vh - cardH - margin);
      }
      if (top < margin) top = margin;

      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
      el.style.opacity = "1";
    }, [canHover, hoverCard, layer]);

    useEffect(() => {
      if (typeof window === "undefined" || !window.matchMedia) return;
      const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
      const update = () => {
        setCanHover(mq.matches);
        if (!mq.matches) setHoverCard(null);
      };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, []);

    const selectedCountry = useMemo(
      () =>
        selectedCountryId
          ? countries.find((c) => c.id === selectedCountryId) ?? null
          : null,
      [countries, selectedCountryId],
    );

    // PROVENANCE_COVERAGE: atlas.choropleth-layer
    // Legend rows for the active layer, plus a trailing "No data" row when
    // at least one mapped country falls back to the neutral no-data fill —
    // a country with a missing value must never inherit a real category.
    const legendEntries = useMemo(() => legendFor(layer), [layer]);
    const activeLayerSource = layerSources[layer];
    const mapTitle = `World map colored by ${ATLAS_LAYER_TITLE[layer]}`;
    const mapDescription = `${ATLAS_LAYER_DESCRIPTION[layer]} ${ATLAS_LAYER_MISSINGNESS[layer]} The synchronized map-layer table after the map provides every map-eligible country, its active value, and its availability.`;
    const hasNoDataCountry = useMemo(
      () =>
        countries.some(
          (c) => fillForLayer(layer, c, layerData[c.id]) === NO_DATA_FILL,
        ),
      [layer, countries, layerData],
    );

    const applyTransform = useCallback(() => {
      const t = transformRef.current;
      if (contentRef.current) {
        contentRef.current.setAttribute(
          "transform",
          `translate(${t.x},${t.y}) scale(${t.k})`,
        );
      }
      if (labelsRef.current) {
        const tier = t.k >= 4.5 ? 3 : t.k >= 2.5 ? 2 : 1;
        labelsRef.current.setAttribute("data-zoom-tier", String(tier));
        // Screen-space labels: project each map-space centroid through the
        // current pan/zoom. Labels live OUTSIDE the scaled group, so their
        // font/halo (set by the sizing effect) never scale with k.
        const labels = labelsRef.current.children;
        for (let i = 0; i < labels.length; i++) {
          const el = labels[i] as SVGTextElement;
          const cx = Number(el.dataset.cx);
          const cy = Number(el.dataset.cy);
          el.setAttribute(
            "transform",
            `translate(${Math.round((cx * t.k + t.x) * 100) / 100},${
              Math.round((cy * t.k + t.y) * 100) / 100
            })`,
          );
        }
      }
    }, []);

    const stopMapAnimation = useCallback(() => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    }, []);

    useEffect(() => stopMapAnimation, [stopMapAnimation]);

    const zoomAround = useCallback(
      (cx: number, cy: number, factor: number) => {
        stopMapAnimation();
        const t = transformRef.current;
        const prevK = t.k;
        const nextK = Math.max(0.8, Math.min(12, prevK * factor));
        const scale = nextK / prevK;
        t.x = cx - (cx - t.x) * scale;
        t.y = cy - (cy - t.y) * scale;
        t.k = nextK;
        applyTransform();
      },
      [applyTransform, stopMapAnimation],
    );

    const animateTo = useCallback(
      (tx: number, ty: number, tk: number) => {
        stopMapAnimation();
        const start = { ...transformRef.current };
        const end = { x: tx, y: ty, k: tk };
        if (reduceMotion) {
          transformRef.current = end;
          applyTransform();
          return;
        }
        const t0 = performance.now();
        const DUR = 650;
        function frame(now: number) {
          const t = Math.min(1, (now - t0) / DUR);
          const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          transformRef.current.x = start.x + (end.x - start.x) * e;
          transformRef.current.y = start.y + (end.y - start.y) * e;
          transformRef.current.k = start.k + (end.k - start.k) * e;
          applyTransform();
          if (t < 1) {
            animationFrameRef.current = requestAnimationFrame(frame);
          } else {
            animationFrameRef.current = null;
          }
        }
        animationFrameRef.current = requestAnimationFrame(frame);
      },
      [applyTransform, reduceMotion, stopMapAnimation],
    );

    const flyTo = useCallback(
      (id: string) => {
        const mappedFocus = mapPaths.find((p) => p.id === id)?.focusBounds;
        const path = contentRef.current?.querySelector(
          `path[data-id="${id}"]`,
        ) as SVGPathElement | null;
        if (!mappedFocus && !path) return;
        const bb = mappedFocus ?? path!.getBBox();
        const cx = bb.x + bb.width / 2;
        const cy = bb.y + bb.height / 2;
        const pad = 2.2;
        const k = Math.min(
          8,
          Math.min(MAP_W / (bb.width * pad), MAP_H / (bb.height * pad)),
        );
        animateTo(MAP_W / 2 - cx * k, MAP_H / 2 - cy * k, k);
      },
      [animateTo, mapPaths],
    );

    useImperativeHandle(
      ref,
      () => ({
        flyTo,
        reset: () => animateTo(0, 0, 1),
      }),
      [flyTo, animateTo],
    );

    // The native country list and pointer/touch map share one selection state.
    // Wait for the geometry to arrive before flying to a list-selected country.
    useEffect(() => {
      if (!selectedCountryId || !mapLoaded) return;
      flyTo(selectedCountryId);
    }, [flyTo, mapLoaded, selectedCountryId, mapPaths]);

    // Label sizing in TRUE screen pixels: 1 CSS px on screen = MAP_W/width
    // user units in the un-transformed label layer. Set once per mount/resize
    // (k-independent — zoom only re-projects positions above).
    useEffect(() => {
      const svg = svgRef.current;
      const g = labelsRef.current;
      if (!svg || !g || !mapLoaded) return;
      const size = () => {
        const w = svg.getBoundingClientRect().width || 1;
        const unit = MAP_W / w; // user units per screen px
        const labelPx = w < 640 ? 9.5 : 12;
        const trackPx = w < 640 ? 0.25 : 0.5;
        g.style.fontSize = `${Math.round(labelPx * unit * 100) / 100}px`;
        g.style.letterSpacing = `${Math.round(trackPx * unit * 100) / 100}px`;
        g.style.strokeWidth = `${Math.round(1.5 * unit * 100) / 100}px`;
        applyTransform(); // re-project after any width change
      };
      size();
      window.addEventListener("resize", size);
      return () => window.removeEventListener("resize", size);
    }, [mapLoaded, applyTransform]);

    useEffect(() => {
      const onMove = (e: MouseEvent) => {
        const d = dragRef.current;
        if (!d.dragging) return;
        if (
          !d.moved &&
          Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) > 4
        ) {
          d.moved = true;
        }
        transformRef.current.x = d.originX + (e.clientX - d.startX);
        transformRef.current.y = d.originY + (e.clientY - d.startY);
        applyTransform();
      };
      const onUp = () => {
        dragRef.current.dragging = false;
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      return () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
    }, [applyTransform]);

    // Wheel zoom requires Ctrl/Cmd so ordinary scrolling past the map is never hijacked.
    useEffect(() => {
      const svg = svgRef.current;
      if (!svg) return;
      const handler = (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const rect = svg.getBoundingClientRect();
        const svgX = ((e.clientX - rect.left) / rect.width) * MAP_W;
        const svgY = ((e.clientY - rect.top) / rect.height) * MAP_H;
        zoomAround(svgX, svgY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
      };
      svg.addEventListener("wheel", handler, { passive: false });
      return () => svg.removeEventListener("wheel", handler);
    }, [zoomAround, mapLoaded]);

    useEffect(() => {
      const svg = svgRef.current;
      if (!svg) return;
      const onTouchStart = (e: TouchEvent) => {
        if (e.touches.length === 1) {
          touchRef.current = {
            lastDist: 0,
            lastX: e.touches[0].clientX,
            lastY: e.touches[0].clientY,
            touches: 1,
          };
        } else if (e.touches.length === 2) {
          e.preventDefault();
          const dx = e.touches[1].clientX - e.touches[0].clientX;
          const dy = e.touches[1].clientY - e.touches[0].clientY;
          touchRef.current = {
            lastDist: Math.hypot(dx, dy),
            lastX: (e.touches[0].clientX + e.touches[1].clientX) / 2,
            lastY: (e.touches[0].clientY + e.touches[1].clientY) / 2,
            touches: 2,
          };
        }
      };
      const onTouchMove = (e: TouchEvent) => {
        e.preventDefault();
        const t = touchRef.current;
        if (e.touches.length === 1 && t.touches === 1) {
          const dx = e.touches[0].clientX - t.lastX;
          const dy = e.touches[0].clientY - t.lastY;
          transformRef.current.x += dx;
          transformRef.current.y += dy;
          applyTransform();
          t.lastX = e.touches[0].clientX;
          t.lastY = e.touches[0].clientY;
        } else if (e.touches.length === 2) {
          const dx = e.touches[1].clientX - e.touches[0].clientX;
          const dy = e.touches[1].clientY - e.touches[0].clientY;
          const dist = Math.hypot(dx, dy);
          const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
          const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
          if (t.lastDist > 0) {
            const rect = svg.getBoundingClientRect();
            const svgX = ((midX - rect.left) / rect.width) * MAP_W;
            const svgY = ((midY - rect.top) / rect.height) * MAP_H;
            zoomAround(svgX, svgY, dist / t.lastDist);
          }
          t.lastDist = dist;
          t.lastX = midX;
          t.lastY = midY;
          t.touches = 2;
        }
      };
      const onTouchEnd = (e: TouchEvent) => {
        if (e.touches.length < 2) touchRef.current.touches = e.touches.length;
      };
      svg.addEventListener("touchstart", onTouchStart, { passive: false });
      svg.addEventListener("touchmove", onTouchMove, { passive: false });
      svg.addEventListener("touchend", onTouchEnd);
      return () => {
        svg.removeEventListener("touchstart", onTouchStart);
        svg.removeEventListener("touchmove", onTouchMove);
        svg.removeEventListener("touchend", onTouchEnd);
      };
    }, [applyTransform, zoomAround, mapLoaded]);

    function handleSvgMouseDown(e: React.MouseEvent) {
      // Start a drag candidate EVERYWHERE — including on countries (owner
      // report: the map could only be grabbed on water). Click-vs-drag is
      // disambiguated by the movement threshold below: a mouseup without
      // movement still selects the country (see the path onClick guard).
      stopMapAnimation();
      dragRef.current = {
        dragging: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        originX: transformRef.current.x,
        originY: transformRef.current.y,
      };
    }

    return (
      <>
        <div className="atlas-map-stage">
        <svg
          ref={svgRef}
          className="world-map"
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-labelledby="atlas-world-map-title atlas-world-map-description"
          onMouseDown={handleSvgMouseDown}
        >
          <title id="atlas-world-map-title">{mapTitle}</title>
          <desc id="atlas-world-map-description">{mapDescription}</desc>
          <defs>
            <pattern
              id="dots"
              x="0"
              y="0"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle
                cx="1"
                cy="1"
                r="0.6"
                fill="var(--color-text-muted)"
                opacity="0.18"
              />
            </pattern>
          </defs>
          <g ref={contentRef} id="mapContent">
            <rect
              x="-1000"
              y="-500"
              width="4000"
              height="2000"
              fill="url(#dots)"
              pointerEvents="none"
            />
            {/* Graticule */}
            <g
              stroke="var(--color-border-subtle)"
              strokeWidth="1"
              fill="none"
              pointerEvents="none"
            >
              {Array.from({ length: 9 }, (_, i) => (
                <line
                  key={`h${i}`}
                  x1={0}
                  x2={MAP_W}
                  y1={(i + 1) * 100}
                  y2={(i + 1) * 100}
                  strokeDasharray="2 6"
                />
              ))}
              {Array.from({ length: 9 }, (_, i) => (
                <line
                  key={`v${i}`}
                  x1={(i + 1) * 200}
                  x2={(i + 1) * 200}
                  y1={0}
                  y2={MAP_H}
                  strokeDasharray="2 6"
                />
              ))}
            </g>
            {/* Country paths — categorical choropleth driven only by the
                active publisher-native layer. Hover signals via stroke
                change instead of fill so the layer color stays visible. */}
            {mapPaths.map((p, i) => {
              const baseFill = p.country
                ? fillForLayer(layer, p.country, layerData[p.country.id])
                : NO_DATA_FILL;
              return (
                <path
                  key={i}
                  d={p.d}
                  fill={baseFill}
                  stroke="var(--color-text-primary)"
                  strokeWidth={p.country ? "0.8" : "0.5"}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  data-id={p.id || undefined}
                  data-iso={p.neId}
                  data-base-fill={baseFill}
                  data-selected={
                    p.country?.id === selectedCountryId ? "1" : "0"
                  }
                  style={{
                    cursor: p.country ? "pointer" : "default",
                    strokeWidth:
                      p.country?.id === selectedCountryId ? "2.4" : undefined,
                    filter:
                      p.country?.id === selectedCountryId
                        ? "brightness(0.88)"
                        : undefined,
                    opacity: p.country
                      ? filteredCountryIds.includes(p.id!)
                        ? 1
                        : 0.25
                      : 0.55,
                    transition: reduceMotion
                      ? "none"
                      : "stroke-width 120ms, filter 120ms, opacity 200ms",
                  }}
                  onMouseEnter={(e) => {
                    if (p.country && canHover) {
                      const el = e.target as SVGPathElement;
                      el.style.strokeWidth = "2";
                      el.style.filter = "brightness(0.92)";
                      setHoverCard({
                        country: p.country,
                        x: e.clientX + 14,
                        y: e.clientY + 14,
                      });
                    }
                  }}
                  onMouseMove={(e) => {
                    if (p.country && canHover)
                      setHoverCard((prev) =>
                        prev
                          ? { ...prev, x: e.clientX + 14, y: e.clientY + 14 }
                          : null,
                      );
                  }}
                  onMouseLeave={(e) => {
                    if (p.country) {
                      const el = e.target as SVGPathElement;
                      const sel = el.getAttribute("data-selected");
                      if (sel !== "1") {
                        el.style.strokeWidth = "";
                        el.style.filter = "";
                      }
                      setHoverCard(null);
                    }
                  }}
                  onClick={(e) => {
                    if (p.country) {
                      e.stopPropagation();
                      // A pan that started on this country ends with a click
                      // event — don't treat it as a selection.
                      if (dragRef.current.moved) return;
                      onCountrySelect(p.country);
                    }
                  }}
                />
              );
            })}
            {/* Country labels — visibility controlled by zoom tier via CSS */}
          </g>

          {/* Country labels — SCREEN-SPACE layer (the top-tier map pattern:
              Mapbox/Google/OSM all keep labels out of the map transform).
              This <g> is a SIBLING of the zoomed content group, so labels
              never scale: each frame applyTransform() projects the map
              centroid to screen coords (cx*k+tx) and font/halo/spacing are
              sized in true screen pixels via the viewBox→viewport ratio.
              Zoom changes WHICH labels show (data-zoom-tier), never their
              size. */}
          <g
            ref={labelsRef}
            className="map-labels"
            data-zoom-tier="1"
            style={{ pointerEvents: "none" }}
          >
            {mapPaths
              .filter((p) => p.country && p.id)
              .map((p) => {
                const tier = p.area > 300 ? 1 : p.area > 30 ? 2 : 3;
                return (
                  <text
                    key={`lbl-${p.id}`}
                    data-tier={tier}
                    data-cx={p.centroid[0]}
                    data-cy={p.centroid[1]}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="var(--font-body)"
                    fontWeight={600}
                  >
                    {p.id!.toUpperCase()}
                  </text>
                );
              })}
          </g>
        </svg>

        {/* Layer switcher — top-left of the map stage; legend sits below stage. */}
        <div className="atlas-indicator">
          <SegmentedControl<AtlasLayerKey>
            value={layer}
            options={ATLAS_LAYER_OPTIONS}
            onChange={onLayerChange}
            ariaLabel="Map data layer"
            className="atlas-layer-switcher"
          />
        </div>

        {/* Compare banner */}
        {pinned.length > 0 && (
          <div className="atlas-compare-banner">
            <span className="atlas-compare-banner__label">Compare</span>
            {[0, 1].map((i) => {
              const pinnedId = pinned[i];
              const pinnedCountry = pinnedId
                ? countries.find((c) => c.id === pinnedId)
                : null;
              return (
                <Chip key={i} variant={pinnedCountry ? "accent" : "neutral"}>
                  <span>{pinnedCountry?.name || "—"}</span>
                  {pinnedCountry && (
                    <button
                      type="button"
                      className="atlas-compare-banner__remove"
                      aria-label={`Remove ${pinnedCountry.name} from comparison`}
                      onClick={() => onUnpinAt(i)}
                    >
                      &times;
                    </button>
                  )}
                </Chip>
              );
            })}
            <Button
              size="sm"
              variant="primary"
              disabled={pinned.length < 2}
              onClick={() => {
                if (pinned.length < 2) return;
                onOpenCompare();
              }}
            >
              Open compare ↗
            </Button>
          </div>
        )}

        {/* HUD bottom */}
        <div className="atlas-hud-bottom">
          <div className="atlas-hud-bottom__left">
            {selectedCountry ? (
              <div className="atlas-selection-card">
                <div className="atlas-selection-card__head">
                  {selectedCountry.iso2 ? (
                    <CountryFlag iso2={selectedCountry.iso2} size={24} decorative />
                  ) : null}
                  <div className="atlas-selection-card__meta">
                    <strong>{selectedCountry.name}</strong>
                    <span>{selectedCountry.gov}</span>
                  </div>
                  {onClearSelection ? (
                    <button
                      type="button"
                      className="atlas-selection-card__close"
                      aria-label={`Clear ${selectedCountry.name} selection`}
                      onClick={onClearSelection}
                    >
                      &times;
                    </button>
                  ) : null}
                </div>
                <div className="atlas-selection-card__actions">
                  <Link
                    href={`/country/${atlasIdToSlug(selectedCountry.id, countries)}`}
                    className="btn btn--primary btn--sm"
                  >
                    Inspect profile →
                  </Link>
                  {onAddSelectedCountry ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!canAddSelectedCountry}
                      onClick={onAddSelectedCountry}
                      aria-label={`Pin ${selectedCountry.name} for comparison`}
                    >
                      {pinned.includes(selectedCountry.id)
                        ? "In comparison"
                        : pinned.length >= 2
                          ? "Compare full"
                          : "Pin to compare"}
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="atlas-hints">
                <div className="cta cta--desktop">
                  <span className="k">Drag</span> to pan &middot;{" "}
                  <span className="k">Ctrl/Cmd + Scroll</span> to zoom &middot;{" "}
                  <span className="k">Click</span> a country to select it
                </div>
                <div className="cta cta--mobile">
                  <span className="k">Pinch</span> to zoom &middot;{" "}
                  <span className="k">Tap</span> a country to select it &middot;{" "}
                  use Country controls to compare
                </div>
              </div>
            )}
          </div>
          <div className="atlas-zoombar">
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => zoomAround(MAP_W / 2, MAP_H / 2, 1.3)}
            >
              <span aria-hidden="true">+</span>
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => zoomAround(MAP_W / 2, MAP_H / 2, 1 / 1.3)}
            >
              <span aria-hidden="true">&minus;</span>
            </button>
            <Tooltip className="atlas-zoombar-reset-tip" content="Reset view">
              <button
                type="button"
                aria-label="Reset view"
                onClick={() => animateTo(0, 0, 1)}
              >
                <RotateCcw size={15} aria-hidden />
              </button>
            </Tooltip>
          </div>
        </div>
        </div>

        {/* Choropleth legend sits below the stage so it never occludes landmass */}
        <div className="atlas-legend-bar">
          <div className="atlas-indicator-legend">
            <div className="atlas-indicator-legend__bins">
              <span className="atlas-indicator-legend__title">
                {ATLAS_LAYER_TITLE[layer]}
              </span>
              <ul
                className="atlas-indicator-legend__list"
                aria-label={`${ATLAS_LAYER_TITLE[layer]} legend`}
              >
                {legendEntries.map((entry) => (
                  <li key={entry.label} className="atlas-indicator-legend__bin">
                    <span
                      className="atlas-indicator-legend__chip"
                      style={{ backgroundColor: entry.fill }}
                      aria-hidden
                    />
                    <span className="atlas-indicator-legend__lbl">
                      {entry.label}
                    </span>
                  </li>
                ))}
                {hasNoDataCountry && (
                  <li className="atlas-indicator-legend__bin">
                    <span
                      className="atlas-indicator-legend__chip"
                      style={{ backgroundColor: NO_DATA_FILL }}
                      aria-hidden
                    />
                    <span className="atlas-indicator-legend__lbl">
                      {NO_DATA_LABEL}
                    </span>
                  </li>
                )}
              </ul>
            </div>
            <div className="atlas-indicator-legend__meta">
              <p className="atlas-indicator-scope">
                <strong>Source:</strong>{" "}
                {activeLayerSource.sourceUrl ? (
                  <a href={activeLayerSource.sourceUrl}>
                    {activeLayerSource.sourceName}
                  </a>
                ) : (
                  activeLayerSource.sourceName
                )}{" "}
                <SourceDot
                  source={activeLayerSource.sourceId}
                  retrievedAt={activeLayerSource.lastSyncedAt}
                />
                {" · "}
                <strong>Vintage:</strong>{" "}
                {activeLayerSource.upstreamVintageLabel ??
                  "No active source vintage is recorded."}
              </p>
              <p className="atlas-indicator-scope">
                {ATLAS_LAYER_DESCRIPTION[layer]} {ATLAS_LAYER_MISSINGNESS[layer]}{" "}
                Map scope: map-eligible sovereign-state entries under
                jurisdiction-status/v1.{" "}
                <Link href="/country">Browse the full reference catalog</Link>.
              </p>
            </div>
          </div>
        </div>

        {/* v2 hover card — portal-rendered and viewport-clamped on pointer devices only */}
        {/* PROVENANCE_COVERAGE: atlas.hover-card */}
        {canHover && hoverCard && typeof document !== "undefined"
          ? createPortal(
              <div
                ref={hoverCardRef}
                className="atlas-hover-card-portal"
                style={{
                  position: "fixed",
                  left: -9999,
                  top: -9999,
                  zIndex: "var(--z-tooltip)",
                  pointerEvents: "none",
                  width: 360,
                  maxHeight: "calc(100dvh - 24px)",
                  overflow: "hidden",
                  opacity: 0,
                }}
              >
                <CountryHoverCard
                  name={hoverCard.country.name}
                  officialName={
                    hoverCard.country.govDetail || hoverCard.country.gov
                  }
                  iso2={hoverCard.country.iso2 ?? hoverCard.country.id.slice(0, 2)}
                  incomeGroup={
                    layerData[hoverCard.country.id]?.incomeGroup ?? null
                  }
                  statusLabel={
                    hoverCard.country.jurisdictionStatus?.label ?? null
                  }
                  heroImageUrl={
                    countryHeroArtUrls(hoverCard.country.id)?.lightSrc ??
                    `/engravings/countries/${hoverCard.country.id.toLowerCase()}.webp`
                  }
                  heroImageDarkUrl={
                    countryHeroArtUrls(hoverCard.country.id)?.darkSrc ??
                    `/engravings/countries/${hoverCard.country.id.toLowerCase()}-dark.webp`
                  }
                  stats={[
                    {
                      label: ATLAS_LAYER_TITLE[layer],
                      value: tooltipValueForLayer(
                        layer,
                        hoverCard.country,
                        layerData[hoverCard.country.id],
                      ),
                    },
                    { label: "Capital", value: hoverCard.country.capital },
                    { label: "Population", value: hoverCard.country.pop },
                  ]}
                  ctaHref={`/country/${hoverCard.country.slug ?? hoverCard.country.id}`}
                />
              </div>,
              document.body,
            )
          : null}
      </>
    );
  },
);
