import Link from "next/link";

import { EditorialPage } from "@/components/editorial/EditorialPage";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { ComparisonSpecimens } from "./specimens/comparison";
import { DistributionSpecimens } from "./specimens/distribution";
import { PaletteSpecimens } from "./specimens/palette";
import { PartsSpecimens } from "./specimens/parts";
import { StateSpecimens } from "./specimens/states";
import { TimeSpecimens } from "./specimens/time";
import "./gallery.css";

const SECTIONS = [
  { id: "time", title: "Change over time", dek: "Lines stop where the publisher has no value.", Specimens: TimeSpecimens },
  { id: "comparison", title: "One value per country", dek: "Rows for names, strips for values, publishers’ own scales.", Specimens: ComparisonSpecimens },
  { id: "distribution", title: "Many countries at once", dek: "Every country is a dot; the one in question stands out.", Specimens: DistributionSpecimens },
  { id: "parts", title: "Parts of a whole", dek: "Seats, shares and what is still missing.", Specimens: PartsSpecimens },
  { id: "states", title: "Nothing to draw", dek: "A figure keeps its place and says why it is empty.", Specimens: StateSpecimens },
  { id: "palette", title: "Colour roles", dek: "Switch the theme to see the other set.", Specimens: PaletteSpecimens },
] as const;

export default function ChartGalleryPage() {
  return (
    <EditorialPage
      width="full"
      breadcrumbs={<Link href="/design-system">Design system</Link>}
      title="Chart kit"
      meta="The figures below use a fixed excerpt of public Atlas data, so they do not change with the site. Hover or tap a mark, or tab to a chart and use the arrow keys."
    >
      {SECTIONS.map(({ id, title, dek, Specimens }) => (
        <section key={id} id={id} className="editorial-section">
          <SectionHeader title={title} dek={dek} />
          <div className="chart-gallery">
            <Specimens />
          </div>
        </section>
      ))}
    </EditorialPage>
  );
}
