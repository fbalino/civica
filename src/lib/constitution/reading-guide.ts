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
}

export interface ReadingGuide {
  entries: GuideEntry[];
  /** Constitute's topics by its own categories, only those the text has. */
  topics: { key: string; label: string; topics: GuideTopic[] }[];
  topicCount: number;
  /** Every heading and numbered article that has a topic or ends one. */
  stops: GuideStop[];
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

/** Topics are gathered per article: Constitute tags the heading of one, or a paragraph under it. */
function stopsOf({ sections, entries }: ConstitutionOutline): GuideStop[] {
  const names = new Map<string, string>();
  const visit = (entry: OutlineEntry, above: string | null) => {
    const own = entry.number ?? entry.title ?? "";
    names.set(entry.id, [entry.title === null || entry.number === null ? above : null, own].filter(Boolean).join(", "));
    for (const { id, number } of entry.articles) if (id !== entry.id) names.set(id, `${own}, ${/^\d|^[IVXLC]+$/.test(number) ? `${articleNoun(entry.span)} ` : ""}${number}`);
    for (const inner of entry.entries) visit(inner, own);
  };
  for (const entry of entries) visit(entry, null);

  const stops: GuideStop[] = [];
  for (const { domId, topics } of sections) {
    const name = names.get(domId);
    if (name !== undefined || stops.length === 0) stops.push({ id: domId, name: name ?? "", topics: [] });
    const stop = stops[stops.length - 1];
    for (const topic of topics) if (!stop.topics.includes(topic)) stop.topics.push(topic);
  }
  // Two in a row without a topic say nothing twice.
  return stops.filter(({ topics }, i) => topics.length > 0 || i === 0 || stops[i - 1].topics.length > 0);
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
    stops: stopsOf(outline),
  };
}
