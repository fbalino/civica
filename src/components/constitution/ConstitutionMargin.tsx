"use client";

import { IntentLink } from "@/components/IntentLink";
import { useMemo } from "react";

import { useReadingPosition } from "@/hooks/useReadingPosition";
import type { GuidePart, GuideStop } from "@/lib/constitution/reading-guide";
import { constitutionReaderPath } from "@/lib/constitution/slugs";

/**
 * What the article under the reader's eye is about, in the page's right margin.
 * Each topic leads to the same question in other constitutions. An article
 * without topics shows those of the part it stands in.
 */
export function ConstitutionMargin({ slug, stops, parts, labels }: { slug: string; stops: readonly GuideStop[]; parts: readonly GuidePart[]; labels: Readonly<Record<string, string>> }) {
  const ids = useMemo(() => stops.map(({ id }) => id), [stops]);
  const at = useReadingPosition(ids);
  const stop = stops.find(({ id }) => id === at) ?? stops[0];
  const part = stop?.part === undefined ? undefined : parts[stop.part];
  const about = part ?? stop;
  return (
    <aside className="constitution-margin" aria-label="Topics of the article being read">
      {about && about.topics.length > 0 ? (
        <div key={part ? part.name : stop.id} data-arrives="">
          <p className="constitution-margin__place">{about.name}</p>
          <p>{part ? "Topics of this part. Compare one with other countries:" : "Compare what it says with other countries:"}</p>
          <ul>
            {about.topics.map((topic) => (
              <li key={topic}>
                <IntentLink href={constitutionReaderPath([slug], { topic })}>{labels[topic]}</IntentLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </aside>
  );
}
