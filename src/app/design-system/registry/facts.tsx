import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Skeleton } from "@/components/editorial/Skeleton";
import { SourceText } from "@/components/editorial/SourceText";

import type { RegistryGroup } from "./types";

export const facts: RegistryGroup = {
  id: "facts",
  title: "Facts and what is folded away",
  entries: [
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
      ],
    },
    {
      name: "Skeleton",
      file: "src/components/editorial/Skeleton.tsx",
      purpose: "Stands where something a reader just asked for will be.",
      rule: "Only after a press, in a part of the page. A page’s first view is never a Skeleton: its server HTML is complete.",
      examples: [{ state: "Three lines", show: <Skeleton label="An example, nothing is loading" /> }],
    },
  ],
};
