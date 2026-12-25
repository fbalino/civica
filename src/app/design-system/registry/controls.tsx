import { X } from "lucide-react";

import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { Checkbox, FieldGroup, Filters, Radio, Select, TextArea, TextField } from "@/components/editorial/Field";
import { SearchField } from "@/components/editorial/SearchField";
import { Toggle } from "@/components/editorial/Toggle";

import { MultiSelectDemo, SegmentedDemo, TabsDemo } from "./control-demos";
import type { RegistryGroup } from "./types";

const REGIONS = ["Africa", "Asia", "Europe"].map((label) => ({ value: label, label }));
const PLACES = [
  { slug: "uruguay", name: "Uruguay", iso2: "UY", capital: "Montevideo" },
  { slug: "japan", name: "Japan", iso2: "JP", capital: "Tokyo" },
  { slug: "kenya", name: "Kenya", iso2: "KE", capital: "Nairobi" },
];

export const controls: RegistryGroup = {
  id: "controls",
  title: "Choosing and filling in",
  intro: "Every way to choose, filter, search, or write something. Each has a label, works from the keyboard, and is large enough for a finger.",
  entries: [
    {
      name: "SegmentedControl",
      file: "src/components/editorial/SegmentedControl.tsx",
      purpose: "One choice of two to five, all on show.",
      rule: "For a choice that changes what a figure shows. Labels of one or two words. More choices, or longer ones, go in a Select. Give it hrefFor when the choice belongs in the address.",
      examples: [
        { state: "Buttons", show: <SegmentedDemo /> },
        { state: "With its label, and links", show: <SegmentedDemo links /> },
        {
          state: "No room for one row",
          show: (
            <div className="ds-narrow">
              <SegmentedDemo many />
            </div>
          ),
        },
      ],
    },
    {
      name: "Tabs",
      file: "src/components/editorial/Tabs.tsx",
      purpose: "Several views of one thing in one place, one at a time.",
      rule: "Only when each view stands alone and nobody compares them. Pages of a country use CountryTabBar. Without scripts every view is on show.",
      examples: [{ state: "Arrow keys, Home, and End move between them", wide: true, show: <TabsDemo /> }],
    },
    {
      name: "Toggle",
      file: "src/components/editorial/Toggle.tsx",
      purpose: "On or off, filled while on.",
      rule: "For filters where several can be on at once. A filter in force that the reader can take away is a Toggle with a cross.",
      examples: [
        {
          state: "On, off, and one to take away",
          show: (
            <div className="toggles">
              <Toggle on href="/design-system/controls#Toggle">
                Parliaments
              </Toggle>
              <Toggle on={false} href="/design-system/controls#Toggle">
                Presidents
              </Toggle>
              <Toggle on href="/design-system/controls#Toggle" aria-label="Take away the filter Uruguay">
                Uruguay
                <X aria-hidden />
              </Toggle>
            </div>
          ),
        },
      ],
    },
    {
      name: "Select",
      file: "src/components/editorial/Field.tsx",
      purpose: "One choice from a list.",
      rule: "The browser’s own control, so a phone opens its wheel and typing finds an option. For every country, use CountrySearchCombobox.",
      examples: [
        { state: "With its label above", show: <Select label="Region" defaultValue="Asia" options={REGIONS} /> },
        { state: "inline", show: <Select inline label="Region" defaultValue="Europe" options={REGIONS} /> },
        { state: "With an error", show: <Select label="Region" defaultValue="" options={[{ value: "", label: "Choose one" }, ...REGIONS]} error="Choose a region." required /> },
      ],
    },
    {
      name: "MultiSelect",
      file: "src/components/editorial/MultiSelect.tsx",
      purpose: "Several choices from a list, in a card.",
      rule: "For a filter with more than about five values. With fewer, show them as Toggles.",
      examples: [{ state: "The button says how many are in force", show: <MultiSelectDemo /> }],
    },
    {
      name: "SearchField",
      file: "src/components/editorial/SearchField.tsx",
      purpose: "Finds something in what is on the page.",
      rule: "Answers while the reader types, and the page says how many it found. For a country, use CountrySearchCombobox.",
      examples: [{ state: "Default", show: <SearchField label="Example search" placeholder="Find a fact" /> }],
    },
    {
      name: "CountrySearchCombobox",
      file: "src/components/CountrySearchCombobox.tsx",
      purpose: "Every search for a country.",
      rule: "Wherever a reader looks for one country, on a page, over a map, a chart, or a long table. It opens the country, or with onSelect shows it in place; then the page names the choice and offers to clear it. It searches the shared directory unless it is given countries. The list opens upwards near the end of the window. A Select of countries is only for a form that must work without scripts, or for one filter among others. Focus stays in the field while arrow keys move through the results; a search that finds nothing says so.",
      examples: [{ state: "Three countries to choose from", show: <CountrySearchCombobox countries={PLACES} ariaLabel="Example country search" placeholder="Try “kenya”" /> }],
    },
    {
      name: "TextField",
      file: "src/components/editorial/Field.tsx",
      purpose: "A short answer.",
      rule: "Always with a label. The hint says what a good answer looks like and stays on show; a placeholder never replaces it. An error says how to put it right, under the field it is about.",
      examples: [
        { state: "With a hint", show: <TextField label="Link to the source" type="url" hint="The page where the publisher prints the figure." /> },
        { state: "Required, with an error", show: <TextField label="Email" type="email" defaultValue="name@" required error="Write the whole address, for example name@example.org." /> },
        { state: "disabled", show: <TextField label="Record" defaultValue="UY-2026" disabled /> },
      ],
    },
    {
      name: "TextArea",
      file: "src/components/editorial/Field.tsx",
      purpose: "A long answer.",
      rule: "As tall as the answer you expect.",
      examples: [{ state: "Default", show: <TextArea label="What is wrong?" rows={3} /> }],
    },
    {
      name: "Checkbox",
      file: "src/components/editorial/Field.tsx",
      purpose: "Yes or no, or several that may all be true.",
      rule: "The label says what is true when it is ticked. The whole line can be pressed.",
      examples: [
        {
          state: "On, off, disabled",
          show: (
            <div>
              <Checkbox label="Include projections" defaultChecked />
              <Checkbox label="Only elected chambers" />
              <Checkbox label="Not available for this series" disabled />
            </div>
          ),
        },
      ],
    },
    {
      name: "Radio",
      file: "src/components/editorial/Field.tsx",
      purpose: "One of several, each with its explanation.",
      rule: "In a FieldGroup, in a form. In a tool, use a SegmentedControl.",
      examples: [
        {
          state: "In a group",
          show: (
            <FieldGroup legend="What is it about?">
              <Radio name="ds-radio" label="A figure" hint="A number, a date, or a unit" defaultChecked />
              <Radio name="ds-radio" label="A name" hint="A person, a party, or a place" />
            </FieldGroup>
          ),
        },
      ],
    },
    {
      name: "FieldGroup",
      file: "src/components/editorial/Field.tsx",
      purpose: "Fields or choices that answer one question.",
      rule: "The question is its legend. row puts short choices side by side.",
      examples: [
        {
          state: "row, with an error",
          show: (
            <FieldGroup legend="Category" row error="Choose a category.">
              <Radio name="ds-group" label="Correction" />
              <Radio name="ds-group" label="Question" />
            </FieldGroup>
          ),
        },
      ],
    },
    {
      name: "Filters",
      file: "src/components/editorial/Field.tsx",
      purpose: "The controls that narrow what is below them.",
      rule: "One row above the list, search first. It answers at once; no Apply button unless the page has to load.",
      examples: [
        {
          state: "Default",
          wide: true,
          show: (
            <Filters label="Example filters">
              <SearchField label="Find a leader" placeholder="Find a leader" />
              <Select label="Role" options={[{ value: "all", label: "All roles" }]} />
              <Select label="Region" options={REGIONS} />
            </Filters>
          ),
        },
      ],
    },
  ],
};
