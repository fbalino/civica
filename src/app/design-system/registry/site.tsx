import { BrandMark } from "@/components/BrandMark";
import { CookieConsentPanel } from "@/components/analytics/CookieConsentPanel";

import type { RegistryGroup } from "./types";

export const site: RegistryGroup = {
  id: "site",
  title: "The site around a page",
  intro: "What every page stands in. A page never draws any of this itself.",
  entries: [
    {
      name: "SiteHeader",
      file: "src/components/SiteHeader.tsx",
      purpose: "The bar at the top: where to go, search, and the theme.",
      rule: "It scrolls away with the page and returns as soon as the reader scrolls up, above the page's own strip. A jump the site makes does not bring it back, and it holds still while a menu, a card or a sheet is open. Its links come from the four nav item files, which the phone menu reads too. Search opens with Command or Control K.",
      seenAt: "At the top of every page.",
      examples: [],
    },
    {
      name: "SiteFooter",
      file: "src/components/SiteFooter.tsx",
      purpose: "What the header does not offer, and the sources Civica uses.",
      rule: "The links under “Footer invariants” in AGENTS.md stay whatever else changes.",
      seenAt: "At the foot of every page.",
      examples: [],
    },
    {
      name: "ErrorPage",
      file: "src/components/ErrorPage.tsx",
      purpose: "What a reader sees when a page fails on our side.",
      rule: "Only from an error boundary. It says that the page exists, offers another try, and prints the reference that finds the failure in the logs. A missing page is the not-found page instead.",
      seenAt: "When a page or a country page fails to load.",
      examples: [],
    },
    {
      name: "skip-link",
      file: "src/app/styles/base.css",
      purpose: "Takes a keyboard past the header.",
      rule: "The first element of every page, leading to #main-content. It appears when it has the focus.",
      seenAt: "Reload this page and press Tab.",
      examples: [],
    },
    {
      name: "BrandMark",
      file: "src/components/BrandMark.tsx",
      purpose: "The mark: six tiles, as on the world map.",
      rule: "Beside the name, or alone as the way home in a docked country strip. Never as decoration.",
      examples: [{ state: "Beside the name", show: <div className="ds-row"><BrandMark /> Civica Atlas</div> }],
    },
    {
      name: "CookieConsentPanel",
      file: "src/components/analytics/CookieConsentPanel.tsx",
      purpose: "Asks once whether Civica may count which pages get opened.",
      rule: "Both answers have the same weight, and nothing loads while it is open. CookieConsentBanner holds it at the foot of the window. A reader can change the answer on the privacy page.",
      examples: [{ state: "The panel, out of its place", wide: true, show: <CookieConsentPanel id="ds-consent" /> }],
    },
  ],
};
