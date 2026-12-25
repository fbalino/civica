"use client";

import { useState, type ReactNode } from "react";

import { Disclosure } from "@/components/editorial/Disclosure";
import { SearchField } from "@/components/editorial/SearchField";

interface Topic {
  key: string;
  label: string;
}

/**
 * Constitute's topics under its own categories, folded, with a field that
 * finds one by name. The caller says what a row holds and where it leads.
 */
export function TopicFinder<T extends Topic>({ label, categories, row, openCategory }: {
  /** Names the field: "Find a topic in the constitution of Japan". */
  label: string;
  categories: readonly { key: string; label: string; topics: readonly T[] }[];
  row: (topic: T) => ReactNode;
  /** The category that holds the current choice, open from the start. */
  openCategory?: string;
}) {
  const [query, setQuery] = useState("");
  const sought = query.trim().toLocaleLowerCase("en");
  // The taxonomy files some topics under two categories.
  const found = sought
    ? [...new Map(categories.flatMap(({ topics }) => topics.filter((topic) => topic.label.toLocaleLowerCase("en").includes(sought)).map((topic) => [topic.key, topic]))).values()]
    : null;
  const list = (topics: readonly T[]) => (
    <ul className="topic-finder__topics">
      {topics.map((topic) => <li key={topic.key}>{row(topic)}</li>)}
    </ul>
  );
  return (
    <div className="topic-finder">
      <SearchField label={label} placeholder="Find a topic" value={query} onChange={(event) => setQuery(event.target.value)} />
      {found === null ? (
        categories.map(({ key, label: name, topics }) => (
          <Disclosure key={key} summary={name} meta={topics.length} open={key === openCategory || undefined}>
            {list(topics)}
          </Disclosure>
        ))
      ) : found.length > 0 ? (
        list(found)
      ) : (
        <p role="status">No topic here matches “{query.trim()}”.</p>
      )}
    </div>
  );
}
