import type { CSSProperties, ReactNode } from "react";

import "@/components/charts/charts.css";
import type { BandArt } from "@/components/charts/power/band";
import { SeatPoster } from "@/components/charts/power/SeatPoster";
import { CountryOutline } from "@/components/charts/world/CountryOutline";
import { Breadcrumbs, type Crumb } from "@/components/editorial/Breadcrumbs";
import { posterEdge, posterLines } from "@/lib/text/poster";
import "./country-band.css";

export interface CountryBandProps {
  name: string;
  /** Leave empty when the band is shown as a preview outside the country page. */
  breadcrumbs?: readonly Crumb[];
  /** A chamber's seats or the country's outline, behind the name. Null leaves the plain band. */
  art?: BandArt;
  /** The line that says what the picture is, with its source. Words only: the picture is hidden from screen readers. */
  note?: ReactNode;
  /** Only the design system passes another tag, to show a band that is not a page's top. */
  nameAs?: "h1" | "p";
}

/**
 * The band across the top of a country page: near black in both themes, the
 * name very large, and the country's own parliament behind it. The picture is
 * dim wherever the name stands, so that the name reads over any color, and
 * grows bright over a long run toward the upper right.
 */
export function CountryBand({ name, breadcrumbs = [], art = null, note, nameAs: Name = "h1" }: CountryBandProps) {
  const { lines, ems } = posterLines(name);
  return (
    <div className="country-band" data-theme="dark">
      {breadcrumbs.length > 0 || note ? (
        <div className="country-band__top">
          {breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : null}
          {note ? <p className="country-band__note">{note}</p> : null}
        </div>
      ) : null}
      <div className="country-band__stage">
        {art?.kind === "seats" ? <SeatPoster blocs={art.blocs} whole={art.whole} /> : null}
        {art?.kind === "outline" ? <CountryOutline iso3={art.iso3} /> : null}
        <div className="country-band__name">
          <Name style={{ "--name-ems": ems, "--name-lines": lines.length } as CSSProperties}>
            {lines.map((line, i) => (
              <span key={line} style={{ "--poster-edge": `${posterEdge(line)}em` } as CSSProperties}>
                {line}
                {i < lines.length - 1 ? " " : null}
              </span>
            ))}
          </Name>
        </div>
      </div>
    </div>
  );
}
