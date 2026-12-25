/**
 * What the reader of a constitution finds beside the text: its contents, its
 * topics, and what the article under the eye is about. Worked out on the
 * server, in the few words the browser needs, so the topic taxonomy is not
 * sent with every constitution.
 */
import { getTopicLabel, getTopicTaxonomy } from "@/lib/constitute/topics";
import { topicPlaces, type ConstitutionOutline, type OutlineEntry } from "./article-nav";

export interface GuideEntry {
  id: string;
  /** "The Diet", or the number where the text gives no title. */
  name: string;
  /** The text gives it only a number. */
  untitled?: true;
  /** "Chapter IV, Articles 41 to 64". */
  note: string | null;
  /** What Constitute says an untitled part is about. */
  about: string | null;
  articles: { id: string; number: string; title?: string }[];
  entries: GuideEntry[];
}

export interface GuideTopic {
  key: string;
  label: string;
  /** Sections that carry it, in the order of the text. */
  places: string[];
}

export interface GuideStop {
  /** The section that opens it. */
  id: string;
  /** "Chapter III, Article 14". */
  name: string;
  topics: string[];
  /** For one without a topic of its own: the part it stands in, by its place in `parts`. */
  part?: number;
}

/** A part of the text and what most of it is about. */
export interface GuidePart {
  name: string;
  topics: string[];
}

export interface ReadingGuide {
  entries: GuideEntry[];
  /** Constitute's topics by its own categories, only those the text has. */
  topics: { key: string; label: string; topics: GuideTopic[] }[];
  topicCount: number;
  /** Every heading and numbered article where what the reader is told changes. */
  stops: GuideStop[];
  parts: GuidePart[];
}

function guideEntry({ id, number, title, span, topics, articles, entries }: OutlineEntry): GuideEntry {
  const about = topics.map(getTopicLabel).join(", ");
  return {
    id,
    name: title ?? number ?? "Untitled part",
    ...(title === null ? { untitled: true as const } : null),
    note: [title === null ? null : number, span].filter(Boolean).join(", ") || null,
    about: about || null,
    articles: articles.map(({ id: at, number: name, title: said }) => (said ? { id: at, number: name, title: said } : { id: at, number: name })),
    entries: entries.map(guideEntry),
  };
}

/** Topics named for a whole part: the ones most of its sections carry. */
const PART_TOPICS = 5;

/**
 * Topics are gathered per article: Constitute tags the heading of one, or a
 * paragraph under it. An article without any falls back on the part around it.
 */
function stopsOf({ sections, entries }: ConstitutionOutline): Pick<ReadingGuide, "stops" | "parts"> {
  const names = new Map<string, string>();
  /** Where each part begins, and the part that holds it. */
  const opens = new Map<string, { name: string; above: string | null }>();
  const visit = (entry: OutlineEntry, above: string | null, holder: string | null = null) => {
    const own = entry.number ?? entry.title ?? "";
    // "Chapter I" alone says nothing beside the text.
    opens.set(entry.id, { name: entry.title ?? [holder && opens.get(holder)?.name, own].filter(Boolean).join(", "), above: holder });
    names.set(entry.id, [entry.title === null || entry.number === null ? above : null, own].filter(Boolean).join(", "));
    for (const { id, number } of entry.articles) if (id !== entry.id) names.set(id, `${own}, ${/^\d|^[IVXLC]+$/.test(number) ? `${articleNoun(entry.span)} ` : ""}${number}`);
    for (const inner of entry.entries) visit(inner, own, entry.id);
  };
  for (const entry of entries) visit(entry, null);

  const seen = new Map<string, Map<string, number>>();
  const within = new Map<string, string>();
  const stops: GuideStop[] = [];
  let part: string | null = null;
  for (const { domId, topics } of sections) {
    if (opens.has(domId)) part = domId;
    if (part) within.set(domId, part);
    for (let at = part; at; at = opens.get(at)?.above ?? null) {
      const counted = seen.get(at) ?? new Map<string, number>();
      for (const topic of topics) counted.set(topic, (counted.get(topic) ?? 0) + 1);
      seen.set(at, counted);
    }
    const name = names.get(domId);
    if (name !== undefined || stops.length === 0) stops.push({ id: domId, name: name ?? "", topics: [] });
    const stop = stops[stops.length - 1];
    for (const topic of topics) if (!stop.topics.includes(topic)) stop.topics.push(topic);
  }
  const parts: GuidePart[] = [];
  const placeOf = new Map<string, number>();
  for (const stop of stops) {
    if (stop.topics.length > 0) continue;
    let at: string | null = within.get(stop.id) ?? null;
    while (at && !seen.get(at)?.size) at = opens.get(at)?.above ?? null;
    if (!at) continue;
    if (!placeOf.has(at)) {
      placeOf.set(at, parts.length);
      parts.push({ name: opens.get(at)!.name, topics: [...seen.get(at)!].sort((a, b) => b[1] - a[1]).slice(0, PART_TOPICS).map(([topic]) => topic) });
    }
    stop.part = placeOf.get(at);
  }
  // Two in a row that would say the same are one.
  return { stops: stops.filter(({ topics, part: own }, i) => i === 0 || topics.length > 0 || stops[i - 1].topics.length > 0 || own !== stops[i - 1].part), parts };
}

/** "Article" for a part whose span counts articles; numbers with no noun of their own are called sections. */
const articleNoun = (span: string | null) => /^(Article|Amendment|Section)/.exec(span ?? "")?.[1] ?? "section";

export function readingGuide(outline: ConstitutionOutline): ReadingGuide {
  const places = topicPlaces(outline.sections);
  const { categories, leaves } = getTopicTaxonomy();
  const topics = categories.flatMap(({ key: category, label }) => {
    const own = new Map(leaves.filter((leaf) => leaf.categoryKey === category && places.has(leaf.key)).map((leaf) => [leaf.key, leaf.label]));
    if (own.size === 0) return [];
    return [{ key: category, label, topics: [...own].map(([key, name]) => ({ key, label: name, places: places.get(key) ?? [] })) }];
  });
  return {
    entries: outline.entries.map(guideEntry),
    topics,
    topicCount: new Set(topics.flatMap((category) => category.topics.map(({ key }) => key))).size,
    ...stopsOf(outline),
  };
}
