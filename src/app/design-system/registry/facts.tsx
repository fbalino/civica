import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { NameGroups } from "@/components/editorial/NameGroups";
import { Disclosure } from "@/components/editorial/Disclosure";
import { PhoneFold } from "@/components/editorial/PhoneFold";
import { Skeleton } from "@/components/editorial/Skeleton";
import { SourceText } from "@/components/editorial/SourceText";
import { ResearchVisualizationDisclosure } from "@/components/research/ResearchVisualizationDisclosure";

import type { RegistryGroup } from "./types";

export const facts: RegistryGroup = {
  id: "facts",
  title: "Facts and what is folded away",
  intro: "For one thing with its properties, and for what a reader may want but did not come for.",
  entries: [
    {
      name: "NameGroups",
      covers: ["NameColumns"],
      file: "src/components/editorial/NameGroups.tsx",
      purpose: "A long list of names under a few headings, each folded into its count.",
      rule: "For names that need no other column: the countries of a year, the members in a region. Turn the bars off where the counts say only how far Civica has looked. NameColumns is the list alone, for the result of a search. For all countries from A to Z, use CountryDirectory.",
      examples: [
        {
          state: "Folded, with bars",
          wide: true,
          show: (
            <NameGroups
              groups={[
                { id: "2028", label: "Est. 2028", count: "3 countries", names: ["Arvenia", "Brask", "Dellmark"].map((name) => ({ id: name, name, href: "#NameGroups" })) },
                { id: "2029", label: "Est. 2029", count: "1 country", names: [{ id: "Corran", name: "Corran" }] },
              ]}
            />
          ),
        },
        {
          state: "Open, without bars, with a note under each name",
          wide: true,
          show: (
            <NameGroups
              open
              bars={false}
              groups={[{ id: "north", label: "North", count: "2 listed", names: [{ id: "a", name: "Arvenia", href: "#NameGroups", note: "Founding member, since 1949" }, { id: "b", name: "Brask", href: "#NameGroups", note: "Since 1982" }] }]}
            />
          ),
        },
      ],
    },
    {
      name: "DefinitionRows",
      file: "src/components/editorial/DefinitionRows.tsx",
      purpose: "Names on the left, their values on the right.",
      rule: "For one thing with many properties. For many things with the same properties, use a DataTable. For the few figures a page opens with, use StatPair.",
      examples: [
        {
          state: "columns={2} where there is room",
          wide: true,
          show: (
            <DefinitionRows
              columns={2}
              rows={[
                { term: "Official name", value: "Republic of Arvenia" },
                { term: "Constitution", value: "Parliamentary republic, federal" },
                { term: "Population", value: "48.2 million", note: "in 2025, an invented figure" },
                { term: "Voting age", value: "18" },
              ]}
            />
          ),
        },
      ],
    },
    {
      name: "Disclosure",
      file: "src/components/editorial/Disclosure.tsx",
      purpose: "Something a reader may want, folded until asked for.",
      rule: "The summary says what is inside. Never fold away a limit that changes how a figure is read. row for a list of them, line for a few words under a figure.",
      examples: [
        {
          state: "row, one open at a time",
          show: (
            <div>
              <Disclosure name="ds-disclosure" summary="Energy" meta="14 facts" open>
                <p>Electricity, oil, gas, and coal.</p>
              </Disclosure>
              <Disclosure name="ds-disclosure" summary="Transport" meta="9 facts">
                <p>Ports, railways, and airports.</p>
              </Disclosure>
            </div>
          ),
        },
        {
          state: "line",
          show: (
            <Disclosure look="line" summary="Show this chart as a table">
              <p>The table goes here.</p>
            </Disclosure>
          ),
        },
      ],
    },
    {
      name: "PhoneFold",
      file: "src/components/editorial/PhoneFold.tsx",
      purpose: "A list that stands open on a wide page and is folded on a phone.",
      rule: "For a list a phone reader scrolls past, with its heading outside. Without scripts it stays open, and a link to something inside opens it. For something folded at every width, use Disclosure.",
      examples: [
        {
          state: "Open here, and one line on a phone",
          show: (
            <PhoneFold summary="Every source on this page">
              <p>The list goes here.</p>
            </PhoneFold>
          ),
        },
      ],
    },
    {
      name: "CiteAccordion",
      file: "src/components/cite/CiteAccordion.tsx",
      purpose: "The citation of this page in four formats.",
      rule: "Once, at the foot of a page that can be cited.",
      examples: [{ state: "Closed", wide: true, show: <CiteAccordion subject="Example" pageTitle="Design system" /> }],
    },
    {
      name: "SourceText",
      file: "src/components/editorial/SourceText.tsx",
      purpose: "Words kept in the language they were published in.",
      rule: "Marks the language and direction for the browser and says that Civica did not translate it.",
      examples: [
        {
          state: "Right to left",
          show: (
            <SourceText languageTag="ar" label="Official source form, Arabic, not translated">
              الجمهورية التونسية
            </SourceText>
          ),
        },
        {
          state: "Hebrew",
          show: (
            <SourceText languageTag="he" label="Official source form, Hebrew, not translated">
              מדינת ישראל
            </SourceText>
          ),
        },
        {
          state: "Japanese",
          show: (
            <SourceText languageTag="ja" label="Official source form, Japanese, not translated">
              日本国
            </SourceText>
          ),
        },
        {
          state: "Longer than its line",
          show: (
            <SourceText languageTag="es-UY" label="Official source form, Spanish, not translated">
              República Oriental del Uruguay, denominación oficial conservada exactamente como fue publicada por la fuente
            </SourceText>
          ),
        },
      ],
    },
    {
      name: "Skeleton",
      file: "src/components/editorial/Skeleton.tsx",
      purpose: "Stands where something a reader just asked for will be.",
      rule: "Only after a press, in a part of the page. A page’s first view is never a Skeleton: its server HTML is complete.",
      examples: [{ state: "Three lines", show: <Skeleton label="An example, nothing is loading" /> }],
    },
    {
      name: "ResearchVisualizationDisclosure",
      file: "src/components/research/ResearchVisualizationDisclosure.tsx",
      purpose: "The source, the gaps, and the way to the data of a drawing that is not from the chart kit.",
      rule: "A kit figure carries all of this itself. Use it only under a drawing that predates the kit, and drop it when the drawing goes.",
      examples: [
        {
          state: "With data on the same page",
          wide: true,
          show: (
            <ResearchVisualizationDisclosure
              title="Example drawing"
              description="An invented drawing, to show the words that go with one."
              sources={[{ id: "world_bank", label: "World Bank", retrievedAt: "2026-10-02", upstreamVintage: "Edition of the third quarter of 2026" }]}
              missingData="Years without a value are left open."
              dataAccess={{ kind: "on_page", href: "#ResearchVisualizationDisclosure", label: "The table under the drawing" }}
            />
          ),
        },
      ],
    },
  ],
};
