import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import "@/app/styles/routes/design-system.css";

import { AtAGlance } from "./AtAGlance";
import { CATALOGUE } from "./catalogue";
import { PartIndex } from "./PartIndex";

/** One specimen runs the real resolver, whose module can reach the database. */
export const revalidate = 2592000;

/** What the system looks like, then every part by name. Each group shows its parts live, in every state. */
export default function DesignSystemPage() {
  return (
    <div className="ds-page">
      <PageHeader
        display
        title="Design system"
        titleId="design-system-title"
        description={
          <>
            Everything a Civica page is made of, shown with the parts the site itself uses. A page arranges them and adds no
            look of its own; what it lacks is added here first. The rules are in <Link href="https://github.com/fbalino/civica/blob/main/DESIGN.md">DESIGN.md</Link>.
          </>
        }
      />
      <div className="page">
        <AtAGlance />
        <section className="ds-section" id="parts">
          <h2>Every part</h2>
          <PartIndex groups={CATALOGUE.groups.map(({ id, title, parts }) => ({ id, title, parts }))} />
        </section>
      </div>
    </div>
  );
}
