"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type ReactNode } from "react";

import { Tabs } from "@/components/editorial/Tabs";
import type { IndexedConstitutionCountry } from "@/lib/db/queries-constitution-index";
import { ConstitutionCrossReferencePane } from "./ConstitutionCrossReferencePane";
import { useComparedCountries } from "./use-compared-countries";

interface ConstitutionExplorerProps {
  slug: string;
  countries: IndexedConstitutionCountry[];
  /** Topics Civica's index has a passage of this constitution for, by key. */
  present: readonly string[];
  sourceRetrievedAt: string | null;
  /** The text, drawn on the server. */
  children: ReactNode;
}

/**
 * Two ways into one constitution: read it, or take a question from it to other
 * countries. The address says which question and which countries (`?topic=`,
 * `?c=`), or only that the reader came to compare (`?view=compare`). It is
 * read here, so every reader shares one cached page.
 */
export function ConstitutionExplorer(props: ConstitutionExplorerProps) {
  const still = <Views {...props} slugs={[props.slug]} topic={null} compare={false} />;
  return (
    <Suspense fallback={still}>
      <FromAddress {...props} />
    </Suspense>
  );
}

function FromAddress(props: ConstitutionExplorerProps) {
  const indexed = useMemo(() => props.countries.map(({ slug }) => slug), [props.countries]);
  const address = useSearchParams();
  return <Views {...props} slugs={useComparedCountries(props.slug, indexed)} topic={address.get("topic")} compare={address.get("view") === "compare"} />;
}

function Views({ slug, countries, present, sourceRetrievedAt, children, slugs, topic, compare }: ConstitutionExplorerProps & { slugs: string[]; topic: string | null; compare: boolean }) {
  // An address that names a question, a second country, or the comparison opens on it.
  const asked = compare || topic !== null || slugs.length > 1 ? `${topic} ${slugs.join(" ")}` : null;
  const [view, setView] = useState({ id: asked ? "compare" : "read", asked });
  if (asked !== view.asked) setView({ id: asked ? "compare" : view.id, asked });
  return (
    <Tabs
      label="Read or compare"
      value={view.id}
      onChange={(id) => setView({ id, asked })}
      items={[
        { id: "read", label: "Read the text", panel: children },
        {
          id: "compare",
          label: "Compare by topic",
          panel: <ConstitutionCrossReferencePane slug={slug} slugs={slugs} countries={countries} present={present} topic={topic} sourceRetrievedAt={sourceRetrievedAt} />,
        },
      ]}
    />
  );
}
