import type { CSSProperties } from "react";

import shapes from "./geometry/world.svg";
import { locatorOf } from "./locator";
import "./locator-map.css";

/**
 * Where a country lies: its part of the world in grey, the whole country in ink. For a
 * masthead or a card, never for data. It shows nothing for a code the world
 * map does not draw.
 */
export function LocatorMap({ iso3, name }: { iso3: string | null; name: string }) {
  const locator = iso3 ? locatorOf(iso3) : null;
  if (!iso3 || !locator) return null;
  const { frame, around, mark, runsOn } = locator;
  const unit = frame.width / 100;
  return (
    <svg
      className="locator-map"
      viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
      style={{ "--locator-shape": `${frame.width} / ${frame.height}` } as CSSProperties}
      data-runs-on={runsOn ? "" : undefined}
      role="img"
      aria-label={`${name} on a map of ${locator.region}`}
    >
      {around.map((code) => <use key={code} href={`${shapes.src}#${code}`} />)}
      <use href={`${shapes.src}#other`} />
      <use href={`${shapes.src}#${iso3}`} className="locator-map__here" />
      {/* Too small to see at this size: a ring says where to look. */}
      {mark ? <circle cx={mark.x} cy={mark.y} r={4 * unit} className="locator-map__ring" /> : null}
    </svg>
  );
}
