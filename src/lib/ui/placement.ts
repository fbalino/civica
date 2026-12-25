/**
 * Where a floating surface goes: beside the thing it belongs to, on the first
 * side where the whole of it fits. Shared by Tooltip and Popover.
 */
export type Side = "below" | "above" | "right" | "left";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PlacementRequest {
  anchor: Box;
  /** The surface's own size, with nothing cut off. */
  size: { width: number; height: number };
  /** What it must stay inside, for instance the window below a docked strip. */
  bounds: Box;
  /** Sides to try, in order. */
  sides: readonly Side[];
  /** Along the anchor: centred on it, or starting where it starts. */
  align: "center" | "start";
  /** The side it already stands on. Beside its anchor it stays there when it grows past the window. */
  current?: Side;
  gap?: number;
}

export interface Placement {
  side: Side;
  left: number;
  top: number;
  /** The most height it may take there. Less than its own height: it scrolls. */
  room: number;
  /** The point nearest the anchor, from the surface's top left corner. */
  originX: number;
  originY: number;
}

const between = (low: number, value: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

export function placeFloating({ anchor, size, bounds, sides, align, current, gap = 8 }: PlacementRequest): Placement {
  const space: Record<Side, number> = {
    below: bounds.bottom - anchor.bottom - gap,
    above: anchor.top - gap - bounds.top,
    right: bounds.right - anchor.right - gap,
    left: anchor.left - gap - bounds.left,
  };
  const vertical = (side: Side) => side === "below" || side === "above";
  const fits = (side: Side) =>
    vertical(side) ? size.height <= space[side] : size.width <= space[side] && size.height <= bounds.bottom - bounds.top;
  const stays = current !== undefined && !vertical(current) && size.width <= space[current];
  // Nothing fits: stay beside the anchor, or take the roomier of above and below, and let it scroll.
  const side = sides.find(fits) ?? (stays ? current : undefined) ?? (space.below >= space.above ? "below" : "above");

  const room = vertical(side) ? Math.max(0, space[side]) : bounds.bottom - bounds.top;
  const height = Math.min(size.height, room);
  const middle = (anchor.left + anchor.right) / 2;
  const left = vertical(side)
    ? between(bounds.left, align === "center" ? middle - size.width / 2 : anchor.left, bounds.right - size.width)
    : side === "right"
      ? anchor.right + gap
      : anchor.left - gap - size.width;
  const top =
    side === "below"
      ? anchor.bottom + gap
      : side === "above"
        ? anchor.top - gap - height
        : between(bounds.top, anchor.top, bounds.bottom - height);

  return {
    side,
    left: Math.round(left),
    top: Math.round(top),
    room: Math.floor(room),
    originX: Math.round(vertical(side) ? between(0, middle - left, size.width) : side === "right" ? 0 : size.width),
    originY: Math.round(vertical(side) ? (side === "below" ? 0 : height) : (anchor.top + anchor.bottom) / 2 - top),
  };
}
