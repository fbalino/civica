import Link from "next/link";
import { Printer } from "lucide-react";

import { Button } from "@/components/editorial/Button";
import { IntentLink } from "@/components/IntentLink";

import type { RegistryGroup } from "./types";

export const actions: RegistryGroup = {
  id: "actions",
  title: "Buttons and links",
  intro: "What a reader presses, and what leads somewhere.",
  entries: [
    {
      name: "Button",
      file: "src/components/editorial/Button.tsx",
      purpose: "Something to press. With an address it is a link that looks the same.",
      rule: "One primary button in a view, for the thing the page is for. Its words say what happens. For a choice that stays in force, use a SegmentedControl, a Checkbox, or a Select.",
      examples: [
        {
          state: "primary, secondary, quiet",
          wide: true,
          show: (
            <div className="ds-row">
              <Button>Compare</Button>
              <Button variant="secondary">Add a country</Button>
              <Button variant="quiet">Clear</Button>
            </div>
          ),
        },
        { state: "danger, to remove or reject", show: <Button variant="danger">Reject</Button> },
        {
          state: "text, for the way on from a section",
          show: (
            <Button variant="text" arrow href="/country">
              All countries
            </Button>
          ),
        },
        {
          state: "sm, for a dense tool",
          show: (
            <div className="ds-row">
              <Button size="sm">Compare</Button>
              <Button size="sm" variant="secondary">
                Download CSV
              </Button>
            </div>
          ),
        },
        {
          state: "disabled, busy",
          show: (
            <div className="ds-row">
              <Button disabled>Compare</Button>
              <Button variant="secondary" busy>
                Sending
              </Button>
            </div>
          ),
        },
      ],
    },
    {
      name: "icon-button",
      file: "src/app/styles/controls.css",
      purpose: "A square the size of a fingertip around one icon.",
      rule: "Only for signs everyone reads: close, search, theme, print. It always has an aria-label; anything less common gets words.",
      examples: [
        {
          state: "Default and small",
          show: (
            <div className="ds-row">
              <button type="button" className="icon-button" aria-label="Print this page, example">
                <Printer aria-hidden />
              </button>
              <button type="button" className="icon-button icon-button--sm" aria-label="Print this page, small example">
                <Printer aria-hidden />
              </button>
            </div>
          ),
        },
      ],
    },
    {
      name: "Links",
      file: "src/app/styles/base.css",
      purpose: "Words that lead somewhere.",
      rule: "In a sentence a link is ink with a quiet line under it, and needs no class. link-quiet is for sources and asides. link-plain is for lists and tables where every name is a link, so the lines would only add noise.",
      examples: [
        {
          state: "In a sentence",
          show: (
            <p>
              Civica explains <Link href="/methodology">how it chooses a source</Link>.
            </p>
          ),
        },
        {
          state: "link-quiet",
          show: (
            <Link className="link-quiet" href="/licensing">
              CIA World Factbook, January 2026
            </Link>
          ),
        },
        {
          state: "link-plain",
          show: (
            <Link className="link-plain" href="/country/uruguay" prefetch={false}>
              Uruguay
            </Link>
          ),
        },
      ],
    },
    {
      name: "IntentLink",
      file: "src/components/IntentLink.tsx",
      purpose: "A link that fetches its page only when a reader reaches for it.",
      rule: "For the header and the footer, and for a link to a page that is first rendered when somebody asks for it, such as a country, a constitution, or an organization. A list of many such links uses next/link with prefetch off. Elsewhere use next/link. It looks like every other link.",
      examples: [{ state: "Default", show: <IntentLink href="/methodology">Methodology</IntentLink> }],
    },
  ],
};
