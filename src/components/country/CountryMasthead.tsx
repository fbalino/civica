import type { ReactNode } from "react";

import { ClassMark } from "./ClassMark";
import { CountryBand, type CountryBandProps } from "./CountryBand";
import "./country-masthead.css";

/** The name, the trail, and the picture are those of `CountryBand`. */
export interface CountryMastheadProps extends CountryBandProps {
  /**
   * The class a publisher gives the country, with the one spot of color on the
   * page. Leave it out where no publisher classes the place.
   */
  classed?: { label: ReactNode; color: string; round?: boolean; /** "V-Dem, version 14", or its source mark. */ by?: ReactNode };
  /** How the country is governed, in a line or two. */
  summary?: ReactNode;
  /** `StatPairs`, status, official names. */
  children?: ReactNode;
  /** `LocatorMap`, and what opens from it. */
  locator?: ReactNode;
}

/**
 * The top of a country page: the band with its name, and under it, on the
 * page's own ground, its class, its figures, and where it lies.
 */
export function CountryMasthead({ classed, summary, children, locator, ...band }: CountryMastheadProps) {
  return (
    <section aria-label="Country header">
      <CountryBand {...band} />
      <div className="masthead__text">
        {locator ? <div className="masthead__locator">{locator}</div> : null}
        <div className="masthead__words">
          {classed ? (
            <p className="masthead__class">
              <ClassMark color={classed.color} round={classed.round} />
              <span>{classed.label}</span>
              {classed.by ? <span className="masthead__by">{classed.by}</span> : null}
            </p>
          ) : null}
          {summary ? <div className={classed ? "masthead__summary" : "masthead__summary masthead__summary--first"}>{summary}</div> : null}
          {children}
        </div>
      </div>
    </section>
  );
}
