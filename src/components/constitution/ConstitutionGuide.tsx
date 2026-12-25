"use client";

import Link from "next/link";
import { Columns2, List } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/editorial/Button";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { Sheet } from "@/components/editorial/Sheet";
import { useReadingPosition } from "@/hooks/useReadingPosition";
import type { GuideEntry, ReadingGuide } from "@/lib/constitution/reading-guide";
import { constitutionReaderPath } from "@/lib/constitution/slugs";
import { TopicFinder } from "./TopicFinder";

type View = "contents" | "topics";
const VIEWS = [
  { value: "contents", label: "Contents" },
  { value: "topics", label: "Topics" },
] as const;

interface ConstitutionGuideProps {
  /** Whose constitution it is, for the landmark's name. */
  country: string;
  slug: string;
  entries: ReadingGuide["entries"];
  topics: ReadingGuide["topics"];
  topicCount: number;
}

/** Up to here the chapters of every part are on show at once; a longer text shows those of the part being read. */
const FEW_PARTS = 4;

const idsOf = (entries: readonly GuideEntry[]): string[] => entries.flatMap(({ id, entries: inner }) => [id, ...idsOf(inner)]);
const holds = (entry: GuideEntry, id: string | null): boolean => id !== null && (entry.id === id || entry.entries.some((inner) => holds(inner, id)));

/** "Chapter II, Rights, Duties and Guarantees": a number alone says nothing on a phone. */
function placeName(path: readonly GuideEntry[]): string {
  const [parent, last] = [path.at(-2), path.at(-1)];
  if (!last) return "Contents";
  return last.untitled && parent ? `${last.name}, ${parent.name}` : last.name;
}

/**
 * The way through a constitution: its parts by name, and the topics Constitute
 * finds in it. Beside the text on a wide page, where the part being read opens
 * to its chapters and articles; on a phone a bar with the name of the part,
 * which opens the same lists as a sheet. Every entry is a plain link.
 */
export function ConstitutionGuide({ country, slug, entries, topics, topicCount }: ConstitutionGuideProps) {
  const ids = useMemo(() => idsOf(entries), [entries]);
  const current = useReadingPosition(ids);
  const [open, setOpen] = useState(false);
  const here = useMemo(() => {
    const path: GuideEntry[] = [];
    for (let level: readonly GuideEntry[] = entries; ; ) {
      const next = level.find((entry) => holds(entry, current));
      if (!next) return path;
      path.push(next);
      level = next.entries;
    }
  }, [entries, current]);

  // The rail scrolls by itself when the text has moved past what it shows.
  const railRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = railRef.current;
    const link = rail?.querySelector<HTMLElement>("[aria-current]");
    if (!rail || !link || rail.scrollHeight <= rail.clientHeight) return;
    const [top, bottom] = [link.offsetTop, link.offsetTop + link.offsetHeight];
    if (top < rail.scrollTop + rail.clientHeight * 0.1 || bottom > rail.scrollTop + rail.clientHeight * 0.8) rail.scrollTo({ top: top - rail.clientHeight * 0.3 });
  }, [current]);

  // The sheet opens on the part being read, not on the first one.
  useEffect(() => {
    if (open) requestAnimationFrame(() => document.querySelector(".constitution-guide--sheet [aria-current]")?.scrollIntoView({ block: "center" }));
  }, [open]);

  const lists = <Lists slug={slug} country={country} entries={entries} topics={topics} topicCount={topicCount} current={current} />;
  return (
    <>
      <div className="constitution-bar">
        <Button variant="quiet" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <List aria-hidden focusable="false" />
          <span>{placeName(here)}</span>
          <span className="sr-only">, open the contents and topics</span>
        </Button>
      </div>
      <nav className="constitution-guide" aria-label={`Contents of the constitution of ${country}`} ref={railRef}>
        {lists}
      </nav>
      <Sheet label="Find your place" open={open} onClose={() => setOpen(false)}>
        <div className="constitution-guide constitution-guide--sheet">{lists}</div>
      </Sheet>
    </>
  );
}

function Lists({ slug, country, entries, topics, topicCount, current }: ConstitutionGuideProps & { current: string | null }) {
  const [view, setView] = useState<View>("contents");
  const untitled = entries.some((entry) => entry.about !== null || entry.entries.some(({ about }) => about !== null));
  return (
    <div className="constitution-guide__lists" data-view={view}>
      <SegmentedControl ariaLabel="Find your place by" value={view} options={VIEWS} onChange={setView} />
      <div data-list="contents">
        <Entries entries={entries} current={current} spread={entries.length <= FEW_PARTS} />
        {untitled ? <p className="constitution-guide__note">Where the text gives a part no title, the words after its number are topics the Constitute Project marks in it.</p> : null}
      </div>
      <div data-list="topics">
        <Topics slug={slug} country={country} topics={topics} topicCount={topicCount} />
      </div>
    </div>
  );
}

/** Only the entries around the reader change as the text moves. */
const Entries = memo(function Entries({ entries, current, spread = false }: { entries: readonly GuideEntry[]; current: string | null; spread?: boolean }) {
  return (
    <ol>
      {entries.map((entry) => {
        const here = holds(entry, current);
        return <Entry key={entry.id} entry={entry} current={here ? current : null} open={here || spread} />;
      })}
    </ol>
  );
});

const Entry = memo(function Entry({ entry: { id, name, note, about, articles, entries }, current, open }: { entry: GuideEntry; current: string | null; open: boolean }) {
  const titled = articles.some(({ title }) => title);
  return (
    <li data-open={open ? "" : undefined}>
      <a href={`#${id}`} data-close="" aria-current={current === id ? "location" : undefined}>
        <span className="constitution-guide__name">
          {name}
          {about ? <span> {about}</span> : null}
        </span>
        {note ? <span className="constitution-guide__extent">{note}</span> : null}
      </a>
      {entries.length > 0 ? <Entries entries={entries} current={current} /> : null}
      {articles.length > 1 ? (
        <ol className={titled ? "constitution-guide__articles" : "constitution-guide__numbers"} aria-label={`Articles in ${name}`}>
          {articles.map(({ id: at, number, title }) => (
            <li key={`${at} ${number}`}>
              <a href={`#${at}`} data-close="">
                {number}
                {title ? <span> {title}</span> : null}
              </a>
            </li>
          ))}
        </ol>
      ) : null}
    </li>
  );
});

function Topics({ slug, country, topics, topicCount }: Pick<ConstitutionGuideProps, "slug" | "country" | "topics" | "topicCount">) {
  return (
    <>
      <p className="constitution-guide__note">
        Civica’s index places {topicCount} of the Constitute Project’s topics in this text. It misses some that stand inside numbered clauses. Follow one to its place, or set it beside other countries.
      </p>
      <TopicFinder
        label={`Find a topic in the constitution of ${country}`}
        categories={topics}
        row={({ key, label, places }) => (
          <>
            <span>
              <a href={`#${places[0]}`} data-close="">{label}</a>
              {places.slice(1).map((place, i) => (
                <a key={place} href={`#${place}`} data-close="" className="constitution-guide__place" aria-label={`${label}, place ${i + 2}`}>{i + 2}</a>
              ))}
            </span>
            <Link href={constitutionReaderPath([slug], { topic: key })} className="constitution-guide__compare" aria-label={`Compare with other countries: ${label}`} title="Compare with other countries">
              <Columns2 aria-hidden focusable="false" />
            </Link>
          </>
        )}
      />
    </>
  );
}
