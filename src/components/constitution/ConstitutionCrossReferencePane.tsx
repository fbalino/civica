"use client";

import { IntentLink } from "@/components/IntentLink";
import { Plus, X } from "lucide-react";
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";

import { CountryFlag } from "@/components/CountryFlag";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { SourceDot } from "@/components/SourceDot";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { Button } from "@/components/editorial/Button";
import { Disclosure } from "@/components/editorial/Disclosure";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { Skeleton } from "@/components/editorial/Skeleton";
import { getTopicTaxonomy } from "@/lib/constitute/topics";
import { FEATURED_TOPICS } from "@/lib/constitution/featured-topics";
import { constitutionSectionDomId } from "@/lib/constitution/section-id";
import { constitutionReaderPath, DEFAULT_MAX_SLUGS } from "@/lib/constitution/slugs";
import type { TopicExcerptCountry } from "@/lib/db/queries-constitution";
import type { IndexedConstitutionCountry } from "@/lib/db/queries-constitution-index";
import { absoluteUrl } from "@/lib/site";
import { inSentence } from "@/lib/text/place-in-sentence";
import { TopicFinder } from "./TopicFinder";

const { categories, leaves } = getTopicTaxonomy();
const LEAF = new Map(leaves.map((leaf) => [leaf.key, leaf]));
const TOPICS_BY_CATEGORY = categories.map(({ key, label }) => ({
  key,
  label,
  topics: [...new Map(leaves.filter((leaf) => leaf.categoryKey === key).map((leaf) => [leaf.key, { key: leaf.key, label: leaf.label }])).values()],
}));

interface ConstitutionCrossReferencePaneProps {
  /** The country being read. */
  slug: string;
  /** Every country beside one another, the one being read first. */
  slugs: string[];
  countries: IndexedConstitutionCountry[];
  /** Topics Civica's index has a passage of this constitution for, by key. */
  present: readonly string[];
  /** From the address; one the taxonomy does not know is ignored. */
  topic: string | null;
  sourceRetrievedAt: string | null;
}

/** The same constitution stays on screen, so only the address changes. */
const go = (path: string) => window.history.pushState(null, "", path);

/**
 * One question, and what each constitution says about it, side by side. With
 * no second country chosen it sets the answers of the three most populous
 * countries that have one beside the one being read. The passages are Civica's own index of the
 * Constitute texts, never a live call.
 */
export function ConstitutionCrossReferencePane({ slug, slugs, countries, present, topic, sourceRetrievedAt }: ConstitutionCrossReferencePaneProps) {
  const known = topic === null ? undefined : LEAF.get(topic);
  const here = useMemo(() => new Set(present), [present]);
  // A reader without a question is offered ones this constitution answers.
  const first = useMemo(() => [...new Set([...FEATURED_TOPICS, ...present])].filter((key) => here.has(key) && LEAF.has(key)).slice(0, FEATURED_TOPICS.length), [here, present]);
  const nameOf = useMemo(() => new Map(countries.map((country) => [country.slug, country.name])), [countries]);
  const link = (key: string) => {
    const path = constitutionReaderPath(slugs, { topic: key });
    return {
      href: path,
      "aria-current": key === known?.key || undefined,
      onClick: (event: MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        go(path);
      },
    } as const;
  };

  return (
    <div className="constitution-compare" data-chosen={known ? "" : undefined}>
      <div className="constitution-compare__topics" id="constitution-topics">
        <h2>Topics</h2>
        <p className="constitution-guide__note">Civica’s index has no passage of this constitution for the topics in grey. It misses some that stand inside numbered clauses.</p>
        <TopicFinder
          key={known?.categoryKey}
          label="Find a topic to compare"
          categories={TOPICS_BY_CATEGORY}
          openCategory={known?.categoryKey}
          row={({ key, label }) => (
            <a {...link(key)} data-absent={here.has(key) ? undefined : ""}>
              {label}
              {here.has(key) ? null : <span className="sr-only">, no passage indexed here</span>}
            </a>
          )}
        />
      </div>
      <div className="constitution-compare__passages">
        {known ? (
          <>
            <h2>{known.label}</h2>
            <p className="constitution-compare__change"><a href="#constitution-topics">Choose another topic</a></p>
            {known.description ? <p className="constitution-compare__about">{known.description}</p> : null}
            <Beside slugs={slugs} countries={countries} nameOf={nameOf} topic={known.key} />
            <Passages key={`${known.key} ${slugs.join(" ")}`} slug={slug} slugs={slugs} nameOf={nameOf} topic={known.key} topicLabel={known.label} sourceRetrievedAt={sourceRetrievedAt} />
          </>
        ) : (
          <EmptyState
            title="Choose a topic to see how constitutions answer it"
            action={
              <ul className="constitution-compare__first">
                {first.map((key) => (
                  <li key={key}><a {...link(key)}>{LEAF.get(key)?.label}</a></li>
                ))}
              </ul>
            }
          >
            <p>Each passage stands under its country, with the article it comes from. You can set up to {DEFAULT_MAX_SLUGS} constitutions side by side.</p>
          </EmptyState>
        )}
      </div>
    </div>
  );
}

/** Which constitutions are side by side, and a search that adds another while there is room. */
function Beside({ slugs, countries, nameOf, topic }: { slugs: string[]; countries: IndexedConstitutionCountry[]; nameOf: ReadonlyMap<string, string>; topic: string }) {
  const options = useMemo(
    () => countries.map(({ slug, name, iso2, iso3, year, yearUpdated }) => ({ slug, name, iso2, iso3, status: (yearUpdated ?? year) ? { label: String(yearUpdated ?? year) } : null })),
    [countries],
  );
  const show = (next: string[]) => go(constitutionReaderPath(next, { topic }));
  return (
    <div className="constitution-compare__beside">
      {slugs.slice(1).map((slug) => (
        <Button key={slug} size="sm" variant="secondary" aria-label={`Remove ${nameOf.get(slug)} from the comparison`} onClick={() => show(slugs.filter((other) => other !== slug))}>
          {nameOf.get(slug)}
          <X aria-hidden />
        </Button>
      ))}
      {slugs.length < DEFAULT_MAX_SLUGS ? (
        <CountrySearchCombobox countries={options} excludeSlugs={slugs} placeholder="Add a country to compare" ariaLabel="Add a constitution to compare" onSelect={({ slug }) => show([...slugs, slug])} />
      ) : (
        <p>{DEFAULT_MAX_SLUGS} constitutions fit side by side. Remove one to add another.</p>
      )}
    </div>
  );
}

type Loaded = { state: "loading" } | { state: "failed" } | { state: "ready"; chosen: TopicExcerptCountry[]; others: TopicExcerptCountry[] };

async function readPassages(topic: string, slugs: readonly string[], signal: AbortSignal): Promise<{ chosen: TopicExcerptCountry[]; others: TopicExcerptCountry[] }> {
  const read = async (path: string) => {
    const response = await fetch(path, { signal });
    if (!response.ok) throw new Error(`Passages answered ${response.status}`);
    return ((await response.json()) as { countries?: TopicExcerptCountry[] }).countries ?? [];
  };
  const query = new URLSearchParams([["topic", topic], ...slugs.map((slug) => ["c", slug])]);
  const [chosen, others] = await Promise.all([
    read(`/api/constitution/excerpts?${query}`),
    slugs.length > 1 ? [] : read(`/api/constitution/excerpts/notable?${new URLSearchParams({ topic, exclude: slugs[0] ?? "" })}`),
  ]);
  return { chosen, others };
}

/** Mounted afresh for every topic and set of countries, so an old answer can never land on a new question. */
function Passages({ slug, slugs, nameOf, topic, topicLabel, sourceRetrievedAt }: Pick<ConstitutionCrossReferencePaneProps, "slug" | "slugs" | "sourceRetrievedAt"> & { nameOf: ReadonlyMap<string, string>; topic: string; topicLabel: string }) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    readPassages(topic, slugs, controller.signal).then(
      (passages) => setLoaded({ state: "ready", ...passages }),
      () => {
        if (!controller.signal.aborted) setLoaded({ state: "failed" });
      },
    );
    return () => controller.abort();
  }, [topic, slugs]);

  if (loaded.state === "loading") return <Skeleton lines={8} label="Loading the passages" />;
  if (loaded.state === "failed") {
    return (
      <Notice tone="danger" live="alert">
        These comparison passages could not be loaded. Try this topic again in a moment.
      </Notice>
    );
  }
  const { chosen, others } = loaded;
  return (
    <>
      {others.length > 0 ? <p className="constitution-compare__others">Beside {inSentence(nameOf.get(slug) ?? slug)}: the most populous countries with a passage on this topic. Add a country above to choose your own.</p> : null}
      <div className="constitution-columns" data-count={slugs.length + others.length}>
        {slugs.map((each) => {
          const entry = chosen.find((country) => country.slug === each);
          return entry ? (
            <CountryPassages key={each} entry={entry} />
          ) : (
            <section key={each} className="constitution-column">
              <h3><IntentLink href={constitutionReaderPath([each])}>{nameOf.get(each) ?? each}</IntentLink></h3>
              <p className="constitution-column__none">Civica’s index has no passage of this constitution on the topic. The index misses topics marked inside numbered clauses, so the text may still answer it.</p>
              <IntentLink href={constitutionReaderPath([each])}>Read the constitution</IntentLink>
            </section>
          );
        })}
        {others.map((entry) => (
          <CountryPassages key={entry.slug} entry={entry} add={() => go(constitutionReaderPath([...slugs, entry.slug], { topic }))} />
        ))}
      </div>
      <p className="constitution-compare__source">
        Every passage is the Constitute Project’s English text, CC BY-NC 3.0. <SourceDot source="constitute_project" retrievedAt={sourceRetrievedAt} />
      </p>
      <CiteAccordion
        subject={`${topicLabel} in the constitutions of ${slugs.map((each) => nameOf.get(each) ?? each).join(", ")}`}
        pageTitle="Constitution comparison"
        url={absoluteUrl(constitutionReaderPath(slugs, { topic }))}
        dataVintage={sourceRetrievedAt}
        sourceNames={["Constitute Project"]}
      />
    </>
  );
}

/** How many passages stand open; a verbose constitution folds the rest. */
const OPEN = 3;

function CountryPassages({ entry: { slug, name, iso2, excerpts }, add }: {
  entry: TopicExcerptCountry;
  /** Keeps a suggested country in the comparison. */
  add?: () => void;
}) {
  const passage = (ex: TopicExcerptCountry["excerpts"][number], i: number) => (
    <div key={`${ex.sectionId} ${i}`} className="constitution-excerpt">
      {ex.articleLabel && !opensWith(ex.excerptHtml, ex.articleLabel) ? <p className="constitution-excerpt__article">{ex.articleLabel}</p> : null}
      <PassageText long={ex.excerptHtml.length > LONG} name={`${name}, ${ex.articleLabel ?? "passage"}`}>
        <div
          className="constitution-prose"
          // The excerpts API establishes the server-side constitution-html/v1
          // trust boundary before returning this fragment to the client.
          dangerouslySetInnerHTML={{ __html: ex.excerptHtml }}
        />
      </PassageText>
      <IntentLink href={constitutionReaderPath([slug], { anchorId: ex.sectionId ? constitutionSectionDomId(ex.sectionId) : undefined })}>Read it in the text</IntentLink>
    </div>
  );
  return (
    <section className="constitution-column" data-arrives="">
      <h3>
        <CountryFlag iso2={iso2} size={18} decorative />
        <IntentLink href={constitutionReaderPath([slug])}>{name}</IntentLink>
        {add ? (
          <Button size="sm" variant="quiet" onClick={add} aria-label={`Keep ${name} in the comparison`}>
            <Plus aria-hidden /> Keep
          </Button>
        ) : null}
      </h3>
      {excerpts.slice(0, OPEN).map(passage)}
      {excerpts.length > OPEN ? (
        <Disclosure look="line" summary={<>{excerpts.length - OPEN} more {excerpts.length - OPEN === 1 ? "passage" : "passages"}</>}>
          {excerpts.slice(OPEN).map((ex, i) => passage(ex, OPEN + i))}
        </Disclosure>
      ) : null}
    </section>
  );
}

/** Markup longer than this is more than a column can show beside three others. */
const LONG = 1400;

/** A passage that would push the other countries off the screen keeps its beginning until a reader asks for the rest. */
function PassageText({ long, name, children }: { long: boolean; name: string; children: ReactNode }) {
  const [open, setOpen] = useState(!long);
  if (!long) return children;
  return (
    <>
      <div className="constitution-excerpt__long" data-open={open ? "" : undefined}>{children}</div>
      <Button variant="text" size="sm" aria-expanded={open} aria-label={`${open ? "Show less" : "Show all"}: ${name}`} onClick={() => setOpen(!open)}>
        {open ? "Show less" : "Show all of it"}
      </Button>
    </>
  );
}

const plain = (text: string) => text.replace(/<[^>]*>|&[a-z]+;|&#\d+;/gi, " ").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

/** Whether the passage already opens with its article's heading, which is then not printed twice. */
function opensWith(html: string, label: string): boolean {
  const heading = plain(/^\s*<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(html)?.[1] ?? "");
  const said = plain(label);
  return heading !== "" && said !== "" && (heading.startsWith(said) || said.startsWith(heading));
}
