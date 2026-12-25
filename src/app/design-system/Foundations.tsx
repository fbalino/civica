import type { CSSProperties } from "react";

import { tokenCatalogue, type CatalogueToken } from "./token-catalogue";

/** What each family of colours is for. A token outside these is listed too. */
const COLOR_FAMILIES: { title: string; use: string; match: RegExp }[] = [
  { title: "Surfaces", use: "The page, what lies on it, and what is set into it. Never a saturated field.", match: /^--(?:surface|scrim)/ },
  { title: "Ink", use: "1 to read, 2 to support, 3 for sources and captions. The on- colours are for dark surfaces.", match: /^--(?:ink|on-)/ },
  { title: "Lines", use: "Hair separates. Mid outlines a control. A section starts under a line of ink.", match: /^--rule/ },
  { title: "The chosen control", use: "The pressed button in a set, the primary action.", match: /^--accent/ },
  { title: "The one being read", use: "The country, party, or point a figure is about.", match: /^--here/ },
  { title: "Marks without identity", use: "Values, context, intervals, and nothing to show. Most charts need only these.", match: /^--(?:mark|interval|nodata)/ },
  { title: "Regimes of the World", use: "V-Dem's four classes, on world maps, their keys, and the small mark beside a country's name.", match: /^--class/ },
  { title: "Constitutional form", use: "Forms of government as the CIA Factbook words them. Names, in no order.", match: /^--form/ },
  { title: "Branches of government", use: "Voters, executive, legislature, courts.", match: /^--branch/ },
  { title: "Publishers", use: "Each keeps its colour on every page.", match: /^--publisher/ },
  { title: "Series", use: "Compared countries and other named things, in this order only.", match: /^--series/ },
  { title: "Parties", use: "Largest party first, when the record gives no colour.", match: /^--party/ },
  { title: "Amounts", use: "Least to most, in one hue.", match: /^--seq/ },
  { title: "Around a reference", use: "Below and above a named value. Neither side is the good one.", match: /^--(?:below|reference|above)/ },
  { title: "State", use: "Of a system, a form, or a source. Never of a country.", match: /^--(?:status|source)/ },
  { title: "On pictures and maps", use: "One value in both themes.", match: /^--(?:overlay|map-label)/ },
];

const isColor = (token: CatalogueToken) => /oklch\(/.test(token.light);
const vars = (style: Record<`--${string}`, string>) => style as CSSProperties;

function Swatches({ tokens }: { tokens: CatalogueToken[] }) {
  return (
    <ul className="ds-swatches">
      {tokens.map(({ name }) => (
        <li key={name} style={vars({ "--swatch": `var(${name})` })}>
          <code>{name}</code>
        </li>
      ))}
    </ul>
  );
}

function Values({ tokens }: { tokens: CatalogueToken[] }) {
  return (
    <dl className="ds-values">
      {tokens.map(({ name, light }) => (
        <div key={name}>
          <dt>
            <code>{name}</code>
          </dt>
          <dd>{light}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tokens, drawn from tokens.css. Nothing on this list is written by hand. */
export function Foundations() {
  const all = tokenCatalogue();
  const colors = all.filter(isColor);
  const rest = all.filter((token) => !isColor(token));
  const family = (prefix: RegExp) => rest.filter(({ name }) => prefix.test(name));
  const shown = /^--(?:text|s-|weight|lead|track|duration|ease|z-)/;

  return (
    <>
      <section className="ds-section" id="colour">
        <h2>Colour</h2>
        <p className="ds-note">
          The page is neutral. Colour belongs to data, each set has one job, and
          no colour is a verdict. Switch the theme to see the other values.
        </p>
        {COLOR_FAMILIES.map(({ title, use, match }) => (
          <div className="ds-family" key={title}>
            <div>
              <h3>{title}</h3>
              <p>{use}</p>
            </div>
            <Swatches tokens={colors.filter(({ name }) => match.test(name))} />
          </div>
        ))}
      </section>

      <section className="ds-section" id="type">
        <h2>Type</h2>
        <p className="ds-note">
          Civica Grotesk for everything, in three weights. Large type is set
          tighter; nothing is set in capitals or wider than normal. Code is the
          one exception and uses the reader&rsquo;s monospace.
        </p>
        <ul className="ds-type">
          {[...family(/^--text-/)].reverse().map(({ name, light }) => (
            <li key={name}>
              <span className="ds-type__sample" style={vars({ "--sample": `var(${name})` })}>
                Uruguay
              </span>
              <code>{name}</code>
              <span>{light}</span>
            </li>
          ))}
        </ul>
        <Values tokens={family(/^--(?:weight|lead|track)/)} />
      </section>

      <section className="ds-section" id="space">
        <h2>Space, lines, and the page</h2>
        <p className="ds-note">
          Steps of 4px. Corners are square and nothing casts a shadow: a line
          separates, and only a mark that stands for a point is round.
        </p>
        <ul className="ds-space">
          {family(/^--s-/).map(({ name, light }) => (
            <li key={name}>
              <code>{name}</code>
              <span>{light}</span>
              <i style={vars({ "--sample": `var(${name})` })} />
            </li>
          ))}
        </ul>
        <Values tokens={rest.filter(({ name }) => !shown.test(name))} />
      </section>

      <section className="ds-section" id="motion">
        <h2>Motion</h2>
        <p className="ds-note">
          Words and numbers are there from the first frame and never move. A
          drawing builds itself once, in about a second. With reduced motion
          nothing travels.
        </p>
        <Values tokens={family(/^--(?:duration|ease)/)} />
      </section>
    </>
  );
}
