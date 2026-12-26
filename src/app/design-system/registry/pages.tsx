import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { BarList } from "@/components/charts/distribution";
import { Breadcrumbs } from "@/components/editorial/Breadcrumbs";
import { FigureSection } from "@/components/editorial/FigureSection";
import { LinkRows } from "@/components/editorial/LinkRows";
import { PageSection } from "@/components/editorial/PageSection";
import { ReadOn } from "@/components/content/ReadOn";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { PageHeader } from "@/components/PageHeader";
import { PhotoPlate } from "@/components/PhotoPlate";
import { Plate } from "@/components/Plate";
import { parliamentPhoto } from "@/lib/country/parliament-photos";
import { darkEngravingCaption, engravingCaption } from "@/lib/data/engraving-captions";

import type { RegistryGroup } from "./types";

const SEATS = [
  { id: "a", label: "Green List", value: 62 },
  { id: "b", label: "National Union", value: 48 },
  { id: "c", label: "Liberal Forum", value: 25 },
  { id: "d", label: "Independents", value: 15 },
];

export const pages: RegistryGroup = {
  id: "pages",
  title: "Page layout",
  intro: "What a page is built on. Every one of them sits on the same grid, so its left edge meets the header and the footer. DESIGN.md says which to pick.",
  entries: [
    {
      name: "PageHeader",
      file: "src/components/PageHeader.tsx",
      purpose: "The heading of a page: a statement, and beside it a sentence or a picture.",
      rule: "Opens every page that is not a country or a document with contents. Nothing goes above the title but the breadcrumbs, and nothing goes behind it. display is for a title of one or two words. Search and filters go in as children.",
      examples: [
        {
          state: "A sentence, with breadcrumbs and a search",
          wide: true,
          show: (
            <PageHeader
              titleAs="p"
              titleId="ds-header-plain"
              breadcrumbs={[{ label: "Methodology", href: "/methodology" }, { label: "Source coverage" }]}
              title="A title that says what the page holds"
              description="One or two sentences on what is here and where it comes from."
            >
              <CountrySearchCombobox countries={[]} placeholder="Find a country" ariaLabel="Demonstration search" />
            </PageHeader>
          ),
        },
        {
          state: "A picture, and display",
          wide: true,
          show: (
            <PageHeader
              titleAs="p"
              titleId="ds-header-plate"
              display
              title="About"
              description="A picture only where it shows something the page is about."
              plate={{ src: "/hero-art/pages/home-governance-evidence.webp", darkSrc: "/hero-art/pages/home-governance-evidence-dark.webp", caption: "A reading room with an armillary sphere and open atlases" }}
            />
          ),
        },
        {
          state: "An article, with its picture larger than its title",
          wide: true,
          show: (
            <PageHeader
              titleAs="p"
              titleId="ds-header-article"
              title="Who actually runs a country"
              description="A guide to head of state, head of government, and where executive power sits."
              plate={{ src: "/blog/who-actually-runs-a-country/cover.webp", caption: "Two chairs, one desk", size: { width: 1600, height: 901 } }}
              largePlate
            />
          ),
        },
      ],
    },
    {
      name: "EditorialPage",
      file: "src/components/editorial/EditorialPage.tsx",
      purpose: "A page on the grid, under its heading.",
      rule: "width=“full” for lists, tools, and figures. The default keeps the whole column at reading width, for a page that is only prose.",
      seenAt: "On /leaders and /constitution, in full.",
      examples: [],
    },
    {
      name: "MethodologyLayout",
      file: "src/components/editorial/MethodologyLayout.tsx",
      purpose: "A document: its title over the page, its contents on the left, its text on the right.",
      rule: "For anything read section by section and cited: methods, policies, terms, articles. Pass header, the same as PageHeader takes, and facts for the version, the date and the state. Each section starts under a line of ink. A link into a folded part opens it. On a phone the contents become one sliding row that docks at the top.",
      seenAt: "On /methodology and the pages under it.",
      examples: [],
    },
    {
      name: "ReaderSidebar",
      file: "src/components/editorial/ReaderSidebar.tsx",
      purpose: "The contents beside a document.",
      rule: "MethodologyLayout brings it. Give the first entry of a run a group when there are more parts than a reader can scan. A long page that is not a document uses SectionNav.",
      seenAt: "On the left of /privacy.",
      examples: [],
    },
    {
      name: "LinkRows",
      file: "src/components/editorial/LinkRows.tsx",
      purpose: "Places to go next, one to a line, with what each one holds.",
      rule: "For a list of pages: methods, articles, records, or the way on from the end of a page. The whole row leads there. For a list of countries use CountryDirectory. For rows of facts use DefinitionRows; for rows that open in place use Disclosure.",
      examples: [
        {
          state: "With a sentence and a state",
          wide: true,
          show: (
            <LinkRows
              label="Demonstration links"
              rows={[
                { href: "/methodology/approach", title: "How we approach data", text: "A plain walkthrough of how sources are compared." },
                { href: "/country/methodology/reconciliation", title: "Reconciliation", text: "How one figure is chosen among several.", meta: "Beta" },
              ]}
            />
          ),
        },
        { state: "Titles alone", wide: true, show: <LinkRows label="Demonstration titles" rows={[{ href: "/glossary", title: "Glossary" }, { href: "/policies", title: "Policies" }]} /> },
      ],
    },
    {
      name: "ReadOn",
      file: "src/components/content/ReadOn.tsx",
      purpose: "The rest of a section of a long document, folded under its first paragraphs.",
      rule: "Only where the opening says what the section holds and the rest is detail. The control names the parts inside, or how the text goes on, and counts the words. Everything stays in the page, so find-in-page and links reach it. MarkdownContent adds it by itself when given fold.",
      examples: [
        { state: "Named by how the text goes on", wide: true, show: <ReadOn subject="How a source is chosen"><p>When two publishers have the same year, the national statistics office goes first. A publisher that repeats another goes after it.</p></ReadOn> },
        { state: "Named by its parts", wide: true, show: <ReadOn subject="How a source is chosen, part by part"><h3>Equal dates</h3><p>The order of publishers decides.</p><h3>Forecasts</h3><p>They never stand in for a measurement.</p></ReadOn> },
      ],
    },
    {
      name: "SectionNav",
      file: "src/components/SectionNav.tsx",
      purpose: "The sections of a long page, in one strip that stays at the top edge.",
      rule: "One at most on a page, under its heading. It marks the section being read and keeps that link in view. For the tabs of a country, which are pages of their own, use CountryTabBar.",
      seenAt: "Under the heading of this page.",
      examples: [],
    },
    {
      name: "PlaceBar",
      file: "src/components/editorial/PlaceBar.tsx",
      purpose: "On a phone, the name of the place being read, and a sheet with the way to all the others.",
      rule: "For a page whose contents stand beside the text when there is room: a constitution, or sections with a ThumbIndex. Put it first in what it leads through, so that it stays as long as that does. It is hidden on wider pages and without scripts, where the contents are on the page.",
      seenAt: "Over a country’s constitution and its data, on a phone.",
      examples: [],
    },
    {
      name: "SectionHeader",
      file: "src/components/editorial/SectionHeader.tsx",
      purpose: "The heading of a section, and a sentence when the title cannot carry it.",
      rule: "No label above it and no number before it, unless the sections are steps.",
      examples: [{ state: "With a sentence", wide: true, show: <SectionHeader title="How a source is chosen" dek="The same six steps for every figure, in the same order." /> }],
    },
    {
      name: "PageSection",
      file: "src/components/editorial/PageSection.tsx",
      purpose: "One part of a long page: a line of ink, a large name, and its figures.",
      rule: "For pages made of figures. The name is a word or two; the findings are the titles of the figures. Give it an id and link to it from a SectionNav. In running text, use SectionHeader.",
      examples: [
        {
          state: "With a sentence that holds for every figure",
          wide: true,
          show: (
            <PageSection title="Legislature" lead={<p>What a reader needs for all of the figures below.</p>}>
              <FigureSection title="The first finding" notes={<p>Its notes.</p>}><div>The figure</div></FigureSection>
            </PageSection>
          ),
        },
      ],
    },
    {
      name: "FigureSection",
      file: "src/components/editorial/FigureSection.tsx",
      purpose: "A finding and its notes beside the figure that shows it.",
      rule: "One finding for each section. The words stay in view while a long figure passes. Set wide for a map or a table that needs the whole page.",
      examples: [
        {
          state: "Beside",
          wide: true,
          show: (
            <FigureSection
              title="Two of the four samples hold most of the seats"
              notes={<><p>What to know before reading the figure.</p><p>Limits belong here too.</p></>}
              source="Invented figures."
            >
              <BarList title="Seats by party" description="Seats in an invented chamber of 150." source="Invented figures." measure="Seats" rowName="Party" headingLevel={4} rows={SEATS} />
            </FigureSection>
          ),
        },
        {
          state: "One kit figure, with beside",
          wide: true,
          show: <BarList beside title="Two of the four samples hold most of the seats" description="Seats in an invented chamber of 150." source="Invented figures." measure="Seats" rowName="Party" headingLevel={4} rows={SEATS} />,
        },
        {
          state: "One kit figure that opens a page, with lead",
          wide: true,
          show: <BarList lead title="Two of the four samples hold most of the seats" description="Seats in an invented chamber of 150." source="Invented figures." measure="Seats" rowName="Party" headingLevel={4} rows={SEATS} />,
        },
        { state: "Above, for a figure that needs the width", wide: true, show: <FigureSection wide title="The words stand over the figure" notes={<p>For maps and wide tables.</p>}><div>The figure</div></FigureSection> },
      ],
    },
    {
      name: "Breadcrumbs",
      file: "src/components/editorial/Breadcrumbs.tsx",
      purpose: "The way back up, starting at Home.",
      rule: "On every page below the first level. PageHeader and EditorialPage take the items and place it.",
      examples: [{ state: "The last item is this page", show: <Breadcrumbs items={[{ label: "Methodology", href: "/methodology" }, { label: "Source coverage" }]} /> }],
    },
    {
      name: "Plate",
      file: "src/components/Plate.tsx",
      purpose: "Art, framed and captioned.",
      rule: "The only way art appears; a real photograph is a PhotoPlate. Never behind words, and only where it shows something the page is about. The caption always says that the picture is AI-assisted and links to the imagery policy.",
      examples: [
        {
          state: "With a caption",
          show: <Plate src="/engravings/countries/ury.webp" darkSrc="/engravings/countries/ury-dark.webp" caption={engravingCaption("ury")} darkCaption={darkEngravingCaption("ury")} />,
        },
        { state: "Without one, the disclosure stays", show: <Plate src="/hero-art/pages/home-governance-evidence.webp" darkSrc="/hero-art/pages/home-governance-evidence-dark.webp" /> },
      ],
    },
    {
      name: "PhotoPlate",
      file: "src/components/PhotoPlate.tsx",
      purpose: "A real photograph, framed and credited.",
      rule: "Real photographs only, of the thing the section is about, never as decoration and never recolored or retouched. The line under it always names the author and links the licence and the file on Wikimedia Commons. It takes a checked record, so no picture appears without one.",
      seenAt: "In the Legislature section of a country page.",
      examples: [
        { state: "The building alone", wide: true, show: <PhotoPlate photo={parliamentPhoto("uruguay")!} /> },
        { state: "Where the picture needs a few words", wide: true, show: <PhotoPlate photo={parliamentPhoto("netherlands")!} /> },
      ],
    },
    {
      name: "MarkdownContent",
      file: "src/components/content/MarkdownContent.tsx",
      purpose: "Prose from content/, with the site's own figures filled in.",
      rule: "The words of /about and the methodology live in content/*.md. Edit them there. A figure in them is a template with a fallback, never typed.",
      seenAt: "On /methodology/approach.",
      examples: [],
    },
  ],
};
