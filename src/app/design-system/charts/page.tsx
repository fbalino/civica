
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { ComposedSection } from "./sections/composed";
import { DistributionSection } from "./sections/distribution";
import { PaletteSection } from "./sections/palette";
import { PowerSection } from "./sections/power";
import { StatesSection } from "./sections/states";
import { TimeSection } from "./sections/time";
import { WorldSection } from "./sections/world";
import "@/app/styles/routes/design-system-charts.css";

const SECTIONS = [
  { id: "power", title: "Who holds power", dek: "Seats, votes, appointments and the rules that turn votes into seats.", Section: PowerSection },
  { id: "world", title: "The world and its records", dek: "Classes on a map, members, gaps in the record and the election calendar.", Section: WorldSection },
  { id: "time", title: "Change over time", dek: "Lines stop where the publisher has no value.", Section: TimeSection },
  { id: "distribution", title: "Values, countries and shares", dek: "Each publisher keeps its own scale. The country in question stands out.", Section: DistributionSection },
  { id: "composed", title: "Built from the parts", dek: "What a page can draw when no form fits.", Section: ComposedSection },
  { id: "states", title: "Nothing to draw", dek: "A figure keeps its place and says why it is empty.", Section: StatesSection },
  { id: "palette", title: "Colour roles", dek: "Switch the theme to see the other set.", Section: PaletteSection },
] as const;

export default function ChartGalleryPage() {
  return (
    <EditorialPage
      width="full"
      breadcrumbs={[{ label: "Design system", href: "/design-system" }, { label: "Chart kit" }]}
      title="Chart kit"
      meta="The figures below use a fixed excerpt of public Atlas data, so they do not change with the site. Hover or tap a mark, or tab to a chart and use the arrow keys."
    >
      {SECTIONS.map(({ id, title, dek, Section }) => (
        <section key={id} id={id} className="editorial-section">
          <SectionHeader title={title} dek={dek} />
          <div className="chart-gallery">
            <Section />
          </div>
        </section>
      ))}
    </EditorialPage>
  );
}
