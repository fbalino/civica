import { Button } from "@/components/editorial/Button";
import { InfoTip, Tooltip } from "@/components/editorial/Tooltip";

import { PopoverDemo, SheetDemo } from "./floating-demos";
import type { RegistryGroup } from "./types";

export const floating: RegistryGroup = {
  id: "floating",
  title: "Over the page",
  intro: "What opens over the page. From smallest to largest: words, a card, a sheet. All of them close with Escape and give the focus back.",
  entries: [
    {
      name: "Tooltip",
      file: "src/components/editorial/Tooltip.tsx",
      purpose: "The words behind an icon or a mark, at once on hover, focus, or tap.",
      rule: "A few words with nothing to press in them. Never the only place a fact is written, and never the browser's own title attribute.",
      examples: [
        {
          state: "On a control",
          show: (
            <Tooltip content="Opens above, or below when there is no room.">
              <Button variant="secondary" size="sm">
                Hover, focus, or tap
              </Button>
            </Tooltip>
          ),
        },
        {
          state: "On a mark that cannot take the focus itself",
          show: (
            <Tooltip content="The mark becomes a stop for the keyboard." triggerRole="img" ariaLabel="Example mark">
              <span className="ds-example__mark" />
            </Tooltip>
          ),
        },
      ],
    },
    {
      name: "InfoTip",
      file: "src/components/editorial/Tooltip.tsx",
      purpose: "A small “i” that explains the value or label it follows.",
      rule: "One sentence. If the explanation has a link or a second paragraph, use a Popover.",
      examples: [
        {
          state: "After a label",
          show: (
            <span>
              Gap between sources
              <InfoTip content="Civica divides the difference by the figure shown." label="How the gap is worked out" />
            </span>
          ),
        },
      ],
    },
    {
      name: "Popover",
      covers: ["PopoverSurface"],
      file: "src/components/editorial/Popover.tsx",
      purpose: "A card about one thing on the page, opened from that thing.",
      rule: "For details a reader may want without leaving: sources, scope, a short set of choices. It never covers its trigger or traps the focus. On a phone it is a bottom sheet. For work that needs the reader's whole attention, use a Sheet.",
      examples: [
        { state: "Opens on press", show: <PopoverDemo /> },
        { state: "Also opens when the pointer rests; a press keeps it", show: <PopoverDemo hover /> },
        { state: "Taller than the window", show: <PopoverDemo long /> },
      ],
    },
    {
      name: "Sheet",
      file: "src/components/editorial/Sheet.tsx",
      purpose: "The one surface that covers the page and must be closed before going on.",
      rule: "bottom for choices and details on a phone, end for a tool beside the page, full for a map or a picture. Closes with its button, Escape, a press outside, or a pull downwards.",
      examples: [
        { state: "bottom", show: <SheetDemo side="bottom" /> },
        { state: "end", show: <SheetDemo side="end" /> },
        { state: "full", show: <SheetDemo side="full" /> },
      ],
    },
  ],
};
