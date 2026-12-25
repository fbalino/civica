import { BrandMark } from "@/components/BrandMark";
import { CivicaLogo } from "@/components/CivicaLogo";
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
      rule: "It scrolls away, and a page's own SectionNav takes its place. Its links come from the four nav item files, which the phone menu reads too. Search opens with Command or Control K.",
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
      rule: "Always beside the name, never as decoration.",
      examples: [{ state: "Beside the name", show: <div className="ds-row"><BrandMark /> Civica Atlas</div> }],
    },
    {
      name: "CivicaLogo",
      file: "src/components/CivicaLogo.tsx",
      purpose: "The earlier mark, a globe.",
      rule: "Only on the administration pages and in social cards, until they take the new one. Do not use it anywhere else.",
      examples: [{ state: "28 pixels", show: <CivicaLogo title="Civica, earlier mark" /> }],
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
