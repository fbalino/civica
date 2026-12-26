import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { Table } from "@/components/editorial/DataTable";
import { InfoNote } from "@/components/sources/InfoNote";
import { SourceCard } from "@/components/sources/SourceCard";
import { SourceComparison, SourceComparisonList } from "@/components/sources/SourceComparison";
import { SourceSteps } from "@/components/sources/SourceSteps";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine, SourceNotes } from "@/components/sources/SourceNotes";
import { CALCULATION_NOTES, createSourceNotes } from "@/lib/provenance/source-notes";

import { SAMPLES } from "./sample-sources";
import { OpenCard } from "./sources-demos";
import type { RegistryGroup } from "./types";

const { differ, family, forecast, same, years, words, review, unused, aside } = SAMPLES;

/** Cited in the order the examples read, then listed: the same calls a page makes. */
const notes = createSourceNotes({
  publishers: {
    wb: { source: "world_bank", name: "World Bank, World Development Indicators", edition: "Edition of the third quarter of 2026", retrievedAt: "2026-10-02", url: "https://data.worldbank.org/" },
    cia: { source: "cia_factbook", edition: "Archived edition of January 2026", retrievedAt: "2026-01-23", url: "https://github.com/factbook/factbook.json" },
  },
  calculations: CALCULATION_NOTES,
});
const cited = {
  value: notes.cite("wb"),
  gap: notes.cite("wb", "cia", "gap"),
  figure: notes.cite("wb", "cia", "gap"),
  comparison: notes.cite("gap"),
};
const listed = notes.list();

/** Two figures in a sentence, also on the front page. */
export const SampleFigures = () => (
  <p>
    Sample Country has <SourceCard {...differ} label="Population" value="4,184,688" /> people, who live{" "}
    <SourceCard {...family} label="Life expectancy at birth" value="78.3" unit="years" />.
  </p>
);

export const sources: RegistryGroup = {
  id: "sources",
  title: "Sources",
  intro: "Where a figure comes from, what other publishers say, and why this one is shown. Every figure on the site carries one of these.",
  entries: [
    {
      name: "SourceCard",
      file: "src/components/sources/SourceCard.tsx",
      purpose: "A reconciled figure, and the card that says where it comes from and why this one is shown.",
      rule: "Every figure Civica chose between publishers is one. The figure itself is the control: a dotted line on hover and focus, always there on a touch screen. Give it the unit too: a number and its unit are never parted. Two dots after them mean two publishers differ for the year shown; mark={false} leaves the dots out where a SourceComparison stands right below and says it. For a figure from one publisher that was never compared, use SourceMark or SourceDot. The country in these examples is invented.",
      examples: [
        {
          state: "In a sentence: rest on a figure, press it, or tap it",
          wide: true,
          show: (
            <p>
              Sample Country has <SourceCard {...differ} label="Population" value="4,184,688" /> people, who live{" "}
              <SourceCard {...family} label="Life expectancy at birth" value="78.3" unit="years" /> on average, in an economy of{" "}
              <SourceCard {...forecast} label="GDP (PPP)" value="$108.5 billion" />.
            </p>
          ),
        },
        {
          state: "Fetched when it opens. These records do not exist, so the card says so and offers another try",
          show: (
            <p>
              Its economy is worth <SourceCard source={forecast.source} label="GDP on request" value="$108.5 billion" />.
            </p>
          ),
        },
        {
          state: "In a table: one tab stop, then the arrow keys",
          wide: true,
          show: (
            <Table>
              <thead>
                <tr>
                  <th scope="col">Country</th>
                  <th scope="col">Population</th>
                  <th scope="col">Life expectancy</th>
                </tr>
              </thead>
              <tbody>
                {["Sample Country", "Example Island"].map((place) => (
                  <tr key={place}>
                    <th scope="row">{place}</th>
                    <td>
                      <SourceCard {...differ} label="Population" place={place} value="4,184,688" />
                    </td>
                    <td>
                      <SourceCard {...family} label="Life expectancy" place={place} value="78.3" unit="years" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ),
        },
        { state: "Several that differ", show: <OpenCard label="Population" value="4,184,688" when="2025" state={{ status: "ready", panel: differ.panel }} /> },
        { state: "Several from one producer", show: <OpenCard label="Life expectancy at birth" value="78.3" unit="years" when="2024" state={{ status: "ready", panel: family.panel }} /> },
        { state: "One measurement and a forecast", show: <OpenCard label="GDP (PPP)" value="$108.5 billion" when="2024" state={{ status: "ready", panel: forecast.panel }} /> },
        { state: "A record that is not used", show: <OpenCard label="Military spending, share of GDP" value="No value" when={null} state={{ status: "ready", panel: unused.panel }} /> },
        { state: "Loading: the figure is already there", show: <OpenCard label="Population" value="4,184,688" when="2025" state={{ status: "loading" }} /> },
        { state: "The sources do not load", show: <OpenCard label="Population" value="4,184,688" when="2025" state={{ status: "error" }} /> },
        { state: "Under review", show: <OpenCard label="Inflation" value="4.7%" when="2025" state={{ status: "ready", panel: review.panel }} /> },
        { state: "The record is newer than the page", show: <OpenCard label="Capital" value="Old Sampleton" when={null} outdated state={{ status: "ready", panel: words.panel }} /> },
      ],
    },
    {
      name: "SourceSteps",
      file: "src/components/sources/SourceSteps.tsx",
      purpose: "The resolver's six steps for one fact, in its own order and in plain words.",
      rule: "SourceComparison and SourceCard fold it under Every step. Alone, only where the steps themselves are the subject, as on the reconciliation page.",
      examples: [{ state: "All six", wide: true, show: <SourceSteps steps={SAMPLES.differ.panel.comparison.steps} /> }],
    },
    {
      name: "SourceComparison",
      covers: ["SourceComparisonList"],
      file: "src/components/sources/SourceComparison.tsx",
      purpose: "How several publishers give one fact, how far apart they are, and why one of them is shown.",
      rule: "inline beside a value, row in a list of facts, figure for a fact worth a chart. All three read one panel. A gap compares only figures for the same year, measured the same way, and carries the page's letter for Civica's arithmetic. Agreement is described, never scored. A record that is held and cannot be drawn is listed under the scale with its year, its figure and the reason.",
      examples: [
        {
          state: "inline",
          show: (
            <ul>
              {[differ, same, years, forecast, words].map(({ panel }) => (
                <li key={panel.factKey}>
                  {panel.comparison.title}: <SourceComparison size="inline" panel={panel} />
                </li>
              ))}
            </ul>
          ),
        },
        { state: "row, in a SourceComparisonList", wide: true, show: <SourceComparisonList panels={[differ, family, same, years].map(({ panel }) => panel)} gapMark={<SourceMark notes={cited.comparison} />} /> },
        { state: "figure", wide: true, show: <SourceComparison size="figure" panel={family.panel} /> },
        { state: "figure, with a record that is not used", wide: true, show: <SourceComparison size="figure" panel={aside.panel} /> },
        { state: "figure, when the figures cannot share a scale", wide: true, show: <SourceComparison size="figure" panel={forecast.panel} /> },
      ],
    },
    {
      name: "InfoNote",
      file: "src/components/sources/InfoNote.tsx",
      purpose: "An icon button that holds definitions, calculations, and method links one press away.",
      rule: "Use for notes that explain how a chart or figure works without crowding the page. Keep what changes how a number is read (missing years, broken lines, forecasts, clipped axes) visible. Opens the shared Popover (a Sheet on a phone), falls back to a Disclosure without scripts, and prints in full on paper.",
      examples: [
        {
          state: "About a chart, beside short publisher names",
          show: (
            <div className="ds-row">
              <span>World Bank, V-Dem</span>
              <InfoNote label="About this chart">
                <p>The bar shows the publisher’s interval for 2024. Each publisher uses its own full scale.</p>
                <p>
                  <a href="/methodology">How Civica reads published series</a>
                </p>
              </InfoNote>
            </div>
          ),
        },
      ],
    },
    {
      name: "SourceMark",
      file: "src/components/sources/SourceMark.tsx",
      purpose: "The number of a publisher's note, or the letter of a Civica calculation, after a value or a sentence.",
      rule: "A page with notes marks every value that is not a SourceCard. Hovering, pressing, or activating a mark opens its source card in place (a Sheet on a phone) with a link to all sources and a way back. Without scripts it remains a link to the foot of the page. Neighbouring marks keep at least a 24px hit target each.",
      examples: [
        {
          state: "One publisher; two and a calculation",
          show: (
            <p>
              Sample Country has 4,184,688 people
              <SourceMark notes={cited.value} />, and two publishers are 2.3% apart
              <SourceMark notes={cited.gap} />.
            </p>
          ),
        },
      ],
    },
    {
      name: "SourceNotes",
      covers: ["SourceLine"],
      file: "src/components/sources/SourceNotes.tsx",
      purpose: "The notes themselves: all of them at the foot of the page, or one compact row of short publisher names under a figure.",
      rule: "One SourceNotes on a page, last. With more than about six sources, fold it on phones. SourceLine goes under a figure or a section with short clickable publisher names that open their source cards, plus an optional InfoNote for calculations or extra notes.",
      examples: [
        { state: "SourceLine, under a figure", show: <SourceLine notes={cited.figure} /> },
        { state: "SourceNotes, folded on a phone", wide: true, show: <SourceNotes notes={{ publishers: listed.publishers.map((note) => ({ ...note, id: `fold-${note.id}` })), calculations: [] }} headingLevel={4} fold /> },
        { state: "SourceNotes, at the foot of the page", wide: true, show: <SourceNotes notes={listed} headingLevel={4} /> },
      ],
    },
    {
      name: "SourceDot",
      covers: ["SourceDotLegend"],
      file: "src/components/SourceDot.tsx",
      purpose: "The source of one value, on a page or in a table that has no numbered notes.",
      rule: "A filled square is a source that is still updated, an open one a fixed edition. The words are on hover, focus and tap, and in its accessible name. In a table or section the dots are one tab stop, with arrow keys between them. A long list repeats one SourceDotLegend instead of the words on every dot.",
      examples: [
        {
          state: "Updated, fixed, experimental, not declared",
          show: (
            <div className="ds-row">
              <span>
                Updated
                <SourceDot source="wikidata" retrievedAt="2026-06-01T12:34:56Z" upstreamVintage="Wikidata revision at retrieval" />
              </span>
              <span>
                Fixed
                <SourceDot source="cia_factbook" retrievedAt="2026-01-15" upstreamVintage="CIA World Factbook 2026 archive" />
              </span>
              <span>
                Experimental
                <SourceDot source="wikidata" retrievedAt={null} state="experimental" upstreamVintage={null} />
              </span>
              <span>
                Not declared
                <SourceDot source="wikidata" retrievedAt={null} state="unknown" upstreamVintage={null} />
              </span>
            </div>
          ),
        },
        {
          state: "With a shared legend",
          show: (
            <>
              <SourceDotLegend scope="ds-demo" dots={[{ source: "world_bank", retrievedAt: "2026-06-01" }]} />
              <dl>
                {["Land", "Water"].map((label) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      Shared provenance
                      <SourceDot source="world_bank" retrievedAt="2026-06-01" legendScope="ds-demo" />
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          ),
        },
      ],
    },
  ],
};
