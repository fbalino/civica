import Link from "next/link";

import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { PageHeader } from "@/components/PageHeader";
import "@/app/styles/routes/design-system.css";

import { CATALOGUE } from "./catalogue";
import { GroupLinks } from "./GroupLinks";
import { PartIndex } from "./PartIndex";

/** The whole system by name. Nothing here is drawn, so the page stays small; each group shows its parts live. */
export default function DesignSystemPage() {
  return (
    <div className="ds-page">
      <PageHeader
        display
        title="Design system"
        titleId="design-system-title"
        description={
          <>
            Everything a Civica page is made of, shown with the parts the site itself uses. A page that needs something else
            gets it added here first. The rules are in <Link href="https://github.com/fbalino/civica/blob/main/DESIGN.md">DESIGN.md</Link>.
          </>
        }
      />
      <div className="page">
        <section className="ds-section">
          <h2>How it is built</h2>
          <DefinitionRows
            rows={[
              { term: "Tokens", value: <><Link href="/design-system/tokens">Every colour, size, and time</Link>, once. Nothing else writes a value.</> },
              { term: "Components", value: "One implementation of each control, table, note, and card." },
              { term: "Chart kit", value: "One frame, one set of marks, and finished forms. No chart is drawn outside it." },
              { term: "Pages", value: "They arrange what is above, and add no look of their own." },
            ]}
          />
        </section>
        <section className="ds-section" id="parts">
          <h2>Every part</h2>
          <PartIndex groups={CATALOGUE.groups.map(({ id, title, parts }) => ({ id, title, parts }))} />
        </section>
        <GroupLinks at="" />
      </div>
    </div>
  );
}
