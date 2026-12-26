import { Almanac } from "@/components/almanac/Almanac";
import { LongText, Unfold } from "@/components/almanac/Unfold";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import sample from "./fixtures/almanac.json";
import type { RegistryGroup } from "./types";

export const almanac: RegistryGroup = {
  id: "almanac",
  title: "The almanac",
  intro: "The Factbook of one place, as something to move around in. It is whole without scripts and on paper.",
  entries: [
    {
      name: "Almanac",
      file: "src/components/almanac/Almanac.tsx",
      purpose: "Everything the CIA World Factbook prints about one place, as something to move around in.",
      rule: "Give it the stored sections and the resolver's outcomes; it decides the rest by the same rules for every place. A subject opens with its few most telling figures. A run of years, male and female, the parts of a whole, and two chambers side by side each become one row; whatever does not fit a shape is printed as it is. Every value is printed exactly once, and a subject the Factbook leaves out is named.",
      examples: [
        {
          state: `The whole component, with a part of Uruguay. ${sample.from}`,
          wide: true,
          show: <Almanac place="Uruguay" sections={sample.sections} retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} />,
        },
      ],
    },
    {
      name: "ThumbIndex",
      file: "src/components/almanac/ThumbIndex.tsx",
      purpose: "Subjects cut into the edge of a long page, like the tabs of a dictionary.",
      rule: "For reference pages far longer than a SectionNav can hold. Put it first inside a .thumb-indexed container. Rest on it to open the list, press to go, drag to scrub, or use the arrow keys. A phone shows a thin picture of it, so give the reader a sheet with the same links there.",
      seenAt: "In the margin beside the almanac above.",
      examples: [],
    },
    {
      name: "LongText",
      file: "src/components/almanac/Unfold.tsx",
      purpose: "Text that keeps two lines until a reader asks for the rest.",
      rule: "Only for text of more than about 150 characters, which is always longer than two lines. Whole without scripts and on paper, and opened by a search or a link that leads into it.",
      examples: [
        {
          state: "Closed until it is pressed",
          show: <LongText name="example">The harbour was chosen for its depth. A town grew around it within twenty years, and the road that joined it to the interior decided where every later town would stand, from the first market to the last railway halt.</LongText>,
        },
      ],
    },
    {
      name: "Unfold",
      file: "src/components/almanac/Unfold.tsx",
      purpose: "A part of a page that opens on request.",
      rule: "Say in the button, or in the line under it, what is inside. Use when=\"narrow\" for a part that is open on a wide page, and when=\"phone\" where a tablet has room for it too.",
      examples: [
        {
          state: "A heading with a line about its contents",
          wide: true,
          show: (
            <div className="almanac-theme">
              <Unfold heading={4} closedLabel={<><span>Constitution and courts</span><span className="almanac-year">7 facts</span></>} about="Constitution, legal system, judicial branch">
                <p>The contents.</p>
              </Unfold>
            </div>
          ),
        },
        {
          state: "Open here, and a button on a phone",
          show: (
            <Unfold when="phone" closedLabel="Read about them" openLabel="Fold them">
              <p>The contents.</p>
            </Unfold>
          ),
        },
      ],
    },
  ],
};
