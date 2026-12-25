import type { CSSProperties, ReactNode } from "react";

import { Breadcrumbs, type Crumb } from "@/components/editorial/Breadcrumbs";
import { posterEdge, posterLines } from "@/lib/text/poster";
import { ClassMark } from "./ClassMark";
import "./country-masthead.css";

export interface CountryMastheadProps {
  name: string;
  breadcrumbs: readonly Crumb[];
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
  /** The country's picture: a `Plate`. */
  plate?: ReactNode;
  /** Only the design system passes another tag, to show a masthead that is not one. */
  nameAs?: "h1" | "p";
}

/**
 * The top of a country page. The name is set as large as its column allows,
 * whatever its length, without measuring anything in the browser. The page
 * stays neutral: color is one small mark beside the class.
 */
export function CountryMasthead({ name, breadcrumbs, classed, summary, children, locator, plate, nameAs: Name = "h1" }: CountryMastheadProps) {
  const { lines, ems } = posterLines(name);
  return (
    <section className="masthead" aria-label="Country header" data-plate={plate ? "" : undefined}>
      <Breadcrumbs items={breadcrumbs} />
      <div className="masthead__name">
        <Name style={{ "--name-ems": ems, "--name-lines": lines.length } as CSSProperties}>
          {lines.map((line, i) => (
            <span key={line} style={{ "--poster-edge": `${posterEdge(line)}em` } as CSSProperties}>
              {line}
              {i < lines.length - 1 ? " " : null}
            </span>
          ))}
        </Name>
      </div>
      {plate ? <div className="masthead__plate">{plate}</div> : null}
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
