import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "./index";
import { readerNameColumn } from "./reader-name";
import {
  constitutions,
  constitutionTopicExcerpts,
  jurisdictions,
} from "./schema";
import { clausesInOrder, withArticleHeadings } from "@/lib/constitution/stored-text";
import {
  sanitizeConstitutionHtml,
  type SanitizedConstitutionHtml,
} from "@/lib/constitution/sanitize-html";

// ---------------------------------------------------------------------------
// Constitution Explorer — read layer (Wave 2, Phase 2b).
//
// Backs the standalone `/constitution` page. Three read paths, all soft-failing
// (try/catch → null/[]) like the rest of the reader pages so the page renders
// coherently when the DB is unreachable:
//
//   getConstitutionWithArticles(slug)  — one country's structured articles + meta
//   getTopicExcerpts(topicKey, ids[])  — cross-reference passages for the pane
//
// All data is our own Constitute-derived DB (constitutions.structured_articles
// + constitution_topic_excerpts, built at ingest time). No live Constitute
// calls happen at page view — the cross-reference pane is a pure indexed query.
//
// Source: Elkins, Ginsburg & Melton, "Constitute: The World's Constitutions to
// Read, Search, and Compare" (constituteproject.org, CC BY-NC 3.0).
// ---------------------------------------------------------------------------

/** One parsed section of a constitution, as stored in `structured_articles`. */
export interface ConstitutionArticle {
  /** Constitute section id, e.g. `section/8`. Stable within a constitution. */
  sectionId: string;
  /** Nearest ancestor article/title heading, e.g. "ARTICLE 1" or "Preamble". */
  headingLabel: string;
  /** Constitute ontology leaf keys tagged on this section (may be empty). */
  topics: string[];
  /** Server-sanitized section HTML under the constitution-html/v1 contract. */
  html: SanitizedConstitutionHtml;
}

/** A single country's full constitution + jurisdiction metadata. */
export interface ConstitutionDetail {
  jurisdictionId: string;
  slug: string;
  name: string;
  iso2: string | null;
  iso3: string | null;
  constituteProjectId: string | null;
  year: number | null;
  yearUpdated: number | null;
  lastFetched: string | null;
  articles: ConstitutionArticle[];
}

/** One cross-reference excerpt, grouped under a peer country. */
export interface TopicExcerptCountry {
  jurisdictionId: string;
  slug: string;
  name: string;
  iso2: string | null;
  /** Passages in this country's constitution tagged with the requested topic. */
  excerpts: Array<{
    sectionId: string | null;
    articleLabel: string | null;
    /** Server-sanitized excerpt HTML under the constitution-html/v1 contract. */
    excerptHtml: SanitizedConstitutionHtml;
  }>;
}

export interface ConstitutionQueryOptions {
  /** Re-throw database failures so an API route can return 503, not 200 + []. */
  throwOnError?: boolean;
}

const MOST_POPULOUS = [
  sql`${jurisdictions.population} DESC NULLS LAST`,
  readerNameColumn,
] as const;

function coerceArticles(raw: unknown): ConstitutionArticle[] {
  if (!Array.isArray(raw)) return [];
  const out: ConstitutionArticle[] = [];
  for (const entry of clausesInOrder(raw)) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const rawHtml = withArticleHeadings(typeof e.html === "string" ? e.html : "");
    if (!rawHtml) continue;
    const html = sanitizeConstitutionHtml(rawHtml);
    if (!html) continue;
    out.push({
      sectionId: typeof e.sectionId === "string" ? e.sectionId : "",
      headingLabel:
        typeof e.headingLabel === "string" && e.headingLabel.trim()
          ? e.headingLabel
          : "",
      topics: Array.isArray(e.topics)
        ? e.topics.filter((t): t is string => typeof t === "string")
        : [],
      html,
    });
  }
  return out;
}

/**
 * Full constitution for a country by civica slug, including parsed articles.
 * Returns null when the slug is unknown or the country has no ingested
 * constitution. By default a database failure also soft-fails to null for the
 * standalone Explorer; country-reader callers may request the error so they
 * can distinguish an outage from an unindexed document.
 */
export async function getConstitutionWithArticles(
  slug: string,
  options: ConstitutionQueryOptions = {},
): Promise<ConstitutionDetail | null> {
  try {
    const rows = await db
      .select({
        jurisdictionId: jurisdictions.id,
        slug: jurisdictions.slug,
        name: readerNameColumn,
        iso2: jurisdictions.iso2,
        iso3: jurisdictions.iso3,
        constituteProjectId: constitutions.constituteProjectId,
        year: constitutions.year,
        yearUpdated: constitutions.yearUpdated,
        lastFetched: constitutions.lastFetched,
        structuredArticles: constitutions.structuredArticles,
      })
      .from(constitutions)
      .innerJoin(
        jurisdictions,
        eq(constitutions.jurisdictionId, jurisdictions.id),
      )
      .where(eq(jurisdictions.slug, slug))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    const articles = coerceArticles(row.structuredArticles);
    if (articles.length === 0) return null;

    return {
      jurisdictionId: row.jurisdictionId,
      slug: row.slug,
      name: row.name,
      iso2: row.iso2,
      iso3: row.iso3,
      constituteProjectId: row.constituteProjectId,
      year: row.year,
      yearUpdated: row.yearUpdated,
      lastFetched: row.lastFetched ? row.lastFetched.toISOString() : null,
      articles,
    };
  } catch (err) {
    console.error("[queries-constitution] getConstitutionWithArticles:", err);
    if (options.throwOnError) throw err;
    return null;
  }
}

/**
 * Cross-reference excerpts for a topic across a set of jurisdictions, grouped
 * by country. Preserves the caller's `jurisdictionIds` order (so the reader's
 * chosen peer order is respected) and drops countries with no matching
 * excerpt. Returns [] on any error / empty input.
 */
export async function getTopicExcerpts(
  topicKey: string,
  jurisdictionIds: string[],
  options: ConstitutionQueryOptions = {},
): Promise<TopicExcerptCountry[]> {
  if (!topicKey || jurisdictionIds.length === 0) return [];
  try {
    const rows = await db
      .select({
        jurisdictionId: constitutionTopicExcerpts.jurisdictionId,
        slug: jurisdictions.slug,
        name: readerNameColumn,
        iso2: jurisdictions.iso2,
        sectionId: constitutionTopicExcerpts.sectionId,
        articleLabel: constitutionTopicExcerpts.articleLabel,
        excerptHtml: constitutionTopicExcerpts.excerptHtml,
      })
      .from(constitutionTopicExcerpts)
      .innerJoin(
        jurisdictions,
        eq(constitutionTopicExcerpts.jurisdictionId, jurisdictions.id),
      )
      .where(
        and(
          eq(constitutionTopicExcerpts.topicKey, topicKey),
          inArray(constitutionTopicExcerpts.jurisdictionId, jurisdictionIds),
        ),
      );

    // Group by jurisdiction, keeping the caller's requested order.
    const byId = new Map<string, TopicExcerptCountry>();
    for (const r of rows) {
      const excerptHtml = sanitizeConstitutionHtml(r.excerptHtml);
      if (!excerptHtml) continue;
      let entry = byId.get(r.jurisdictionId);
      if (!entry) {
        entry = {
          jurisdictionId: r.jurisdictionId,
          slug: r.slug,
          name: r.name,
          iso2: r.iso2,
          excerpts: [],
        };
        byId.set(r.jurisdictionId, entry);
      }
      // Cap excerpts per country so one verbose constitution can't flood the
      // pane; the reader opens the full country to read everything.
      if (entry.excerpts.length < 8) {
        entry.excerpts.push({
          sectionId: r.sectionId,
          articleLabel: r.articleLabel,
          excerptHtml,
        });
      }
    }

    return jurisdictionIds
      .map((id) => byId.get(id))
      .filter((e): e is TopicExcerptCountry => e != null);
  } catch (err) {
    console.error("[queries-constitution] getTopicExcerpts:", err);
    if (options.throwOnError) throw err;
    return [];
  }
}

/**
 * Whose passages stand beside a constitution until the reader chooses: the
 * most populous countries that have one on the topic, each with its longest.
 * A reader can guess the rule, and a tiny country with a long text does not
 * come up for every topic. Best-effort; returns [] on error.
 */
export async function getNotableTopicPeers(
  topicKey: string,
  excludeJurisdictionId: string,
  limit = 3,
  options: ConstitutionQueryOptions = {},
): Promise<TopicExcerptCountry[]> {
  if (!topicKey) return [];
  try {
    const longest = db
      .selectDistinctOn([constitutionTopicExcerpts.jurisdictionId], {
        jurisdictionId: constitutionTopicExcerpts.jurisdictionId,
        sectionId: constitutionTopicExcerpts.sectionId,
        articleLabel: constitutionTopicExcerpts.articleLabel,
        excerptHtml: constitutionTopicExcerpts.excerptHtml,
      })
      .from(constitutionTopicExcerpts)
      .where(
        and(
          eq(constitutionTopicExcerpts.topicKey, topicKey),
          ne(constitutionTopicExcerpts.jurisdictionId, excludeJurisdictionId),
        ),
      )
      .orderBy(
        constitutionTopicExcerpts.jurisdictionId,
        sql`length(${constitutionTopicExcerpts.excerptHtml}) DESC`,
        constitutionTopicExcerpts.sectionId,
      )
      .as("longest");
    const rows = await db
      .select({
        jurisdictionId: longest.jurisdictionId,
        slug: jurisdictions.slug,
        name: readerNameColumn,
        iso2: jurisdictions.iso2,
        sectionId: longest.sectionId,
        articleLabel: longest.articleLabel,
        excerptHtml: longest.excerptHtml,
      })
      .from(longest)
      .innerJoin(jurisdictions, eq(longest.jurisdictionId, jurisdictions.id))
      .orderBy(...MOST_POPULOUS)
      // One or two may turn out to hold nothing a reader could be shown.
      .limit(limit * 2);

    const peers: TopicExcerptCountry[] = [];
    for (const r of rows) {
      const excerptHtml = sanitizeConstitutionHtml(r.excerptHtml);
      if (!excerptHtml || peers.length === limit) continue;
      peers.push({
        jurisdictionId: r.jurisdictionId,
        slug: r.slug,
        name: r.name,
        iso2: r.iso2,
        excerpts: [{ sectionId: r.sectionId, articleLabel: r.articleLabel, excerptHtml }],
      });
    }
    return peers;
  } catch (err) {
    console.error("[queries-constitution] getNotableTopicPeers:", err);
    if (options.throwOnError) throw err;
    return [];
  }
}

/** Where a topic can begin: the most populous countries with a passage on it. */
export type TopicStarts = ReadonlyMap<string, { slug: string; name: string }[]>;

/**
 * For each topic, the few countries its comparison opens on. A failed read
 * throws, so a cached page never offers a topic that leads nowhere.
 */
export async function getTopicStarts(
  topicKeys: readonly string[],
  limit = 3,
): Promise<TopicStarts> {
  const rows = await db
    .select({
      topicKey: constitutionTopicExcerpts.topicKey,
      slug: jurisdictions.slug,
      name: readerNameColumn,
    })
    .from(constitutionTopicExcerpts)
    .innerJoin(
      jurisdictions,
      eq(constitutionTopicExcerpts.jurisdictionId, jurisdictions.id),
    )
    .where(inArray(constitutionTopicExcerpts.topicKey, [...topicKeys]))
    .groupBy(
      constitutionTopicExcerpts.topicKey,
      jurisdictions.slug,
      readerNameColumn,
      jurisdictions.population,
    )
    .orderBy(...MOST_POPULOUS);
  const starts = new Map<string, { slug: string; name: string }[]>();
  for (const { topicKey, slug, name } of rows) {
    const held = starts.get(topicKey) ?? [];
    if (held.length < limit) held.push({ slug, name });
    starts.set(topicKey, held);
  }
  return starts;
}

export async function getConstitution(jurisdictionId: string) {
  const results = await db
    .select()
    .from(constitutions)
    .where(eq(constitutions.jurisdictionId, jurisdictionId))
    .limit(1);
  return results[0] ?? null;
}
