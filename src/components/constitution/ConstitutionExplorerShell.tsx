"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState, type ComponentProps } from "react";
import { ConstitutionReadingColumn } from "./ConstitutionReadingColumn";
import { ConstitutionCrossReferencePane } from "./ConstitutionCrossReferencePane";
import { useComparedCountries } from "./use-compared-countries";
import type { ConstitutionDetail } from "@/lib/db/queries-constitution";
import type { TopicCategory, TopicLeaf } from "@/lib/constitute/topics";

interface ConstitutionExplorerShellProps {
  primaryConstitution: ConstitutionDetail;
  /** Countries whose constitution can be compared. */
  indexedSlugs: string[];
  sourceRetrievedAt: string | null;
  categories: TopicCategory[];
  leaves: TopicLeaf[];
}

/**
 * Client coordinator for the explorer's two panes — the reading column (which
 * carries its own OUTLINE nav, so the page reads as three zones: outline ·
 * reading · compare) and the cross-reference pane. Country management lives in
 * the page header (`ConstitutionCountryBar`), not here.
 *
 * Owns the one piece of shared client state — the topic keys of the article
 * currently in view — so the reading column can feed one-click topic chips to
 * the cross-reference pane.
 */
export function ConstitutionExplorerShell({
  primaryConstitution,
  indexedSlugs,
  sourceRetrievedAt,
  categories,
  leaves,
}: ConstitutionExplorerShellProps) {
  const [activeArticleTopics, setActiveArticleTopics] = useState<string[]>([]);

  const handleActiveTopics = useCallback((topics: string[]) => {
    setActiveArticleTopics(topics);
  }, []);

  const pane = {
    categories,
    leaves,
    primary: { slug: primaryConstitution.slug, name: primaryConstitution.name },
    activeArticleTopics,
    sourceRetrievedAt,
  };

  return (
    <div className="constitution-explorer">
      <div className="constitution-explorer-middle">
        <ConstitutionReadingColumn
          constitution={primaryConstitution}
          sourceRetrievedAt={sourceRetrievedAt}
          onActiveTopicsChange={handleActiveTopics}
        />
      </div>

      <div className="constitution-explorer-right">
        {/* The cached page holds the pane for this constitution alone; the
            browser then applies the `?c=` peers and `?topic=`. */}
        <Suspense
          fallback={
            <ConstitutionCrossReferencePane
              {...pane}
              slugs={[primaryConstitution.slug]}
              hasPeers={false}
            />
          }
        >
          <ComparedCrossReferencePane {...pane} indexedSlugs={indexedSlugs} />
        </Suspense>
      </div>
    </div>
  );
}

type PaneProps = ComponentProps<typeof ConstitutionCrossReferencePane>;

/** The cross-reference pane for the peers and topic in the address. */
function ComparedCrossReferencePane({
  indexedSlugs,
  ...pane
}: Omit<PaneProps, "slugs" | "hasPeers" | "initialTopic"> & {
  indexedSlugs: string[];
}) {
  const slugs = useComparedCountries(pane.primary.slug, indexedSlugs);
  // Validated against the taxonomy, so an unknown key is ignored.
  const topic = useSearchParams().get("topic");
  const initialTopic =
    pane.leaves.find((leaf) => leaf.key === topic)?.key ?? null;
  return (
    <ConstitutionCrossReferencePane
      {...pane}
      slugs={slugs}
      hasPeers={slugs.length > 1}
      initialTopic={initialTopic}
    />
  );
}
