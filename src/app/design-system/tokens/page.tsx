import { readFileSync } from "node:fs";
import path from "node:path";

import type { Metadata } from "next";
import type { CSSProperties } from "react";

import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { PageHeader } from "@/components/PageHeader";
import { SectionNav } from "@/components/SectionNav";
import { readTokenModel } from "@/lib/design/token-model";
import "@/app/styles/routes/design-system.css";

import { GroupLinks } from "../GroupLinks";
import { COLOR_FAMILIES, VALUE_FAMILIES, type TokenFamily } from "./families";

export const metadata: Metadata = {
  title: "Colour, type, and space, design system",
  description: "Every design token of Civica Atlas with its value in both themes, read from the stylesheet itself.",
  robots: { index: false, follow: true },
};

const SECTIONS = [
  { id: "colour", label: "Colour" },
  { id: "type", label: "Type" },
  { id: "space", label: "Space and lines" },
  { id: "motion", label: "Motion" },
  { id: "layers", label: "Layers" },
];

const vars = (style: Record<`--${string}`, string>) => style as CSSProperties;

/** Every token, drawn from tokens.css. No value on this page is written by hand. */
export default function TokensPage() {
  // The path is spelled out so that the build packs the file with the page.
  const model = readTokenModel(readFileSync(path.join(process.cwd(), "src/app/styles/tokens.css"), "utf8"));
  const names = [...model.light.keys()];
  const inFamily = ({ match }: TokenFamily) => names.filter((name) => match.test(name));
  const ground = { light: model.resolve("--surface-page", "light"), dark: model.resolve("--surface-page", "dark") };

  const values = (family: TokenFamily) => (
    <DefinitionRows columns={2} rows={inFamily(family).map((name) => ({ term: <code>{name}</code>, key: name, value: model.light.get(name), note: model.notes.get(name) }))} />
  );
  const heading = ({ title, use }: TokenFamily) => (
    <div>
      <h3>{title}</h3>
      {use ? <p>{use}</p> : null}
    </div>
  );

  return (
    <div className="ds-page">
      <PageHeader
        breadcrumbs={[{ label: "Design system", href: "/design-system" }, { label: "Colour, type, and space" }]}
        title="Colour, type, and space"
        description="Every value the site may use, read from src/app/styles/tokens.css. If none fits, add one there first."
      />
      <SectionNav items={SECTIONS} />
      <div className="page">
        <section className="ds-section" id="colour">
          <h2>Colour</h2>
          <p className="ds-note">
            The page is neutral. Colour belongs to data, each set has one job, and no colour is a verdict. The left half of a
            swatch is the light theme, the right half the dark one.
          </p>
          {COLOR_FAMILIES.map((family) => (
            <div className="ds-family" key={family.title}>
              {heading(family)}
              <ul className="ds-swatches">
                {inFamily(family).map((name) => (
                  <li key={name}>
                    <span
                      className="ds-swatch"
                      style={vars({
                        "--ground-light": ground.light,
                        "--ground-dark": ground.dark,
                        "--swatch-light": model.resolve(name, "light"),
                        "--swatch-dark": model.resolve(name, "dark"),
                      })}
                    />
                    <code>{name}</code>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="ds-section" id="type">
          <h2>Type</h2>
          <p className="ds-note">
            Civica Grotesk for everything. Nothing is set in capitals or wider than normal. Code is the one exception and uses
            the reader&rsquo;s monospace. Sizes from 28 up step down on a phone by themselves.
          </p>
          <ul className="ds-type">
            {inFamily(VALUE_FAMILIES.sizes).reverse().map((name) => (
              <li key={name}>
                <span className="ds-type__sample" style={vars({ "--sample": `var(${name})` })}>
                  Uruguay
                </span>
                <code>{name}</code>
                <span>{model.light.get(name)}</span>
              </li>
            ))}
          </ul>
          <div className="ds-family">
            {heading(VALUE_FAMILIES.setting)}
            {values(VALUE_FAMILIES.setting)}
          </div>
        </section>

        <section className="ds-section" id="space">
          <h2>Space and lines</h2>
          <p className="ds-note">Steps of 4px, named by how many.</p>
          <ul className="ds-space">
            {inFamily(VALUE_FAMILIES.steps).map((name) => (
              <li key={name}>
                <code>{name}</code>
                <span>{model.light.get(name)}</span>
                <i style={vars({ "--sample": `var(${name})` })} />
              </li>
            ))}
          </ul>
          {[VALUE_FAMILIES.grid, VALUE_FAMILIES.lines].map((family) => (
            <div className="ds-family" key={family.title}>
              {heading(family)}
              {values(family)}
            </div>
          ))}
        </section>

        <section className="ds-section" id="motion">
          <h2>Motion</h2>
          <p className="ds-note">
            Words and numbers are there from the first frame and never move. A drawing builds itself once, in about a second.
            With reduced motion nothing travels.
          </p>
          {values(VALUE_FAMILIES.motion)}
        </section>

        <section className="ds-section" id="layers">
          <h2>Layers</h2>
          <p className="ds-note">A lower layer cannot cover a higher one. Everything that floats over the page is on this scale.</p>
          {values(VALUE_FAMILIES.layers)}
        </section>
        <GroupLinks at="tokens" />
      </div>
    </div>
  );
}
