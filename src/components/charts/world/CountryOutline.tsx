import type { CSSProperties } from "react";

import shapes from "./geometry/world.svg";
import { reachOf } from "./locator";

/** One country's whole shape, against the right of its box. For the band behind a name, never for data. */
export function CountryOutline({ iso3 }: { iso3: string }) {
  const { x, y, width, height } = reachOf(iso3);
  return (
    <svg className="country-outline" viewBox={`${x} ${y} ${width} ${height}`} preserveAspectRatio="xMaxYMid meet" style={{ "--across": width, "--high": height } as CSSProperties} aria-hidden="true" focusable="false">
      <use href={`${shapes.src}#${iso3}`} />
    </svg>
  );
}
