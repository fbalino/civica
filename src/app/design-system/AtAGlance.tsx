import { readFileSync } from "node:fs";
import path from "node:path";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { ClassMark } from "@/components/country/ClassMark";
import { ChartArrival } from "@/components/charts";
import { PartsBar, SeatStrip, YearRun } from "@/components/charts/inline";
import { Button } from "@/components/editorial/Button";
import { Tag } from "@/components/editorial/Tag";
import { SourceCard } from "@/components/sources/SourceCard";
import { readTokenModel } from "@/lib/design/token-model";

import { SegmentedDemo } from "./registry/control-demos";
import { SAMPLES } from "./registry/sample-sources";
import { COLOR_FAMILIES, VALUE_FAMILIES } from "./tokens/families";

/** The page itself, then four sets that carry data. The rest is on the page of tokens. */
const RIBBONS = ["Surfaces", "Ink", "Regimes of the World", "Branches of government", "Series", "Amounts"];
const WEIGHTS = { "--weight-text": "Text", "--weight-label": "Label", "--weight-head": "Head" };

const sample = (value: string) => ({ "--sample": value }) as CSSProperties;

function Panel({ title, href, about, children }: { title: string; href: string; about: ReactNode; children: ReactNode }) {
  return (
    <section className="ds-glance__panel">
      <h2>
        <Link href={href}>{title}</Link>
      </h2>
      <p>{about}</p>
      {children}
    </section>
  );
}

/** What the system looks like: its tokens, read from the stylesheet, and a few of its parts, live. */
export function AtAGlance() {
  // The path is spelled out so that the build packs the file with the page.
  const model = readTokenModel(readFileSync(path.join(process.cwd(), "src/app/styles/tokens.css"), "utf8"));
  const named = (match: RegExp) => [...model.light.keys()].filter((name) => match.test(name));
  const sizes = named(VALUE_FAMILIES.sizes.match).filter((name) => /\d$/.test(name)).reverse();
  return (
    <div className="ds-glance">
      <Panel title="Color" href="/design-system/tokens#color" about="Every color, size, and time is a token, written once. The page is neutral, so color can belong to data.">
        <dl className="ds-ribbons">
          {COLOR_FAMILIES.filter(({ title }) => RIBBONS.includes(title)).map(({ title, match }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>
                <span className="sr-only">{named(match).length} colors</span>
                {named(match).map((name) => (
                  <i key={name} title={name} style={sample(`var(${name})`)} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title="Type" href="/design-system/tokens#type" about="One family, three weights. Large type is set tighter. Nothing else writes a size.">
        <div>
          <p className="ds-glance__letters" aria-hidden="true">
            Aa
          </p>
          <p className="ds-glance__row">
            {Object.entries(WEIGHTS).map(([token, name]) => (
              <span key={token} style={{ fontWeight: `var(${token})` }}>
                {name}
              </span>
            ))}
          </p>
          <p className="ds-glance__row">
            <span className="sr-only">Sizes in pixels: </span>
            {sizes.map((name) => (
              <span key={name} style={{ fontSize: `var(${name})` }}>
                {name.replace("--text-", "")}{" "}
              </span>
            ))}
          </p>
        </div>
      </Panel>
      <Panel title="Components" href="#parts" about="One implementation of each control, table, note, and card.">
        <div className="ds-glance__parts">
          <div className="ds-row">
            <Button size="sm" href="/design-system/actions">Open</Button>
            <Button size="sm" variant="secondary" href="/design-system/actions#Button">Compare</Button>
            <Tag>Beta</Tag>
          </div>
          <SegmentedDemo />
          <div className="ds-row">
            <ClassMark color="var(--class-lib)" round /> Liberal democracy
          </div>
          <p>
            Sample Country has <SourceCard {...SAMPLES.differ} label="Population" value="4,184,688" /> people, who live{" "}
            <SourceCard {...SAMPLES.family} label="Life expectancy at birth" value="78.3" unit="years" />.
          </p>
        </div>
      </Panel>
      <Panel title="Chart kit" href="/design-system/figures" about="One frame, one set of marks, and finished forms. No chart is drawn outside it.">
        <ChartArrival className="ds-glance__parts" onLoad>
          <div>
            Green List, 62 of 150 seats
            <SeatStrip chamber={{ id: "sample", name: "Assembly", total: 150, parties: [{ id: "a", name: "Green List", seats: 62 }, { id: "b", name: "National Union", seats: 48 }, { id: "c", name: "Liberal Forum", seats: 25 }, { id: "d", name: "Others", seats: 15, remainder: true }] }} />
          </div>
          <PartsBar whole={100} parts={[{ name: "Services", value: 58, text: "58%" }, { name: "Industry", value: 27, text: "27%" }, { name: "Farming", value: 15, text: "15%" }]} />
          <YearRun points={[{ year: 2023, value: 7.9, text: "7.9%" }, { year: 2024, value: 8.4, text: "8.4%" }, { year: 2025, value: 8.1, text: "8.1%" }]} />
          <p className="ds-glance__note">Invented values.</p>
        </ChartArrival>
      </Panel>
    </div>
  );
}
