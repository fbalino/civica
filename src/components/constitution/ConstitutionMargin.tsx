"use client";

import Link from "next/link";
import { useMemo } from "react";

import { useReadingPosition } from "@/hooks/useReadingPosition";
import type { GuideStop } from "@/lib/constitution/reading-guide";
import { constitutionReaderPath } from "@/lib/constitution/slugs";

/**
 * What the article under the reader's eye is about, in the page's right margin.
 * Each topic leads to the same question in other constitutions.
 */
export function ConstitutionMargin({ slug, stops, labels }: { slug: string; stops: readonly GuideStop[]; labels: Readonly<Record<string, string>> }) {
  const ids = useMemo(() => stops.map(({ id }) => id), [stops]);
  const at = useReadingPosition(ids);
  const stop = stops.find(({ id }) => id === at) ?? stops.find(({ topics }) => topics.length > 0);
  return (
    <aside className="constitution-margin" aria-label="Topics of the article being read">
      {stop && stop.topics.length > 0 ? (
        <div key={stop.id} data-arrives="">
          <p className="constitution-margin__place">{stop.name}</p>
          <p>Compare what it says with other countries:</p>
          <ul>
            {stop.topics.map((topic) => (
              <li key={topic}>
                <Link href={constitutionReaderPath([slug], { topic })}>{labels[topic]}</Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </aside>
  );
}
