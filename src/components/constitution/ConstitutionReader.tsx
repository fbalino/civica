import { SourceDot } from "@/components/SourceDot";
import { InfoNote } from "@/components/sources/InfoNote";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { getTopicLabel } from "@/lib/constitute/topics";
import { buildConstitutionOutline, type RenderableSection, type SectionKind } from "@/lib/constitution/article-nav";
import { readingGuide } from "@/lib/constitution/reading-guide";
import { constitutionDocumentContext } from "@/lib/constitution/search-contract";
import type { ConstitutionDetail } from "@/lib/db/queries-constitution";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { ConstitutionGuide } from "./ConstitutionGuide";
import { ConstitutionHashFocus } from "./ConstitutionHashFocus";
import { ConstitutionMargin } from "./ConstitutionMargin";

/**
 * One constitution to read, on the country's Constitution tab and in the
 * Constitution Explorer: the facts of the document, then the way through it,
 * the text, and what the article being read is about. Everything but the
 * place-keeping renders on the server.
 */
export function ConstitutionReader({ constitution, sourceRetrievedAt }: {
  constitution: ConstitutionDetail;
  /** The day Civica last fetched this country's text (APR-D179). */
  sourceRetrievedAt: string | null;
}) {
  const outline = buildConstitutionOutline(constitution.articles);
  const guide = readingGuide(outline);
  const labels = Object.fromEntries([...guide.stops, ...guide.parts].flatMap(({ topics }) => topics.map((topic) => [topic, getTopicLabel(topic)])));
  return (
    <div>
      <DocumentFacts constitution={constitution} sourceRetrievedAt={sourceRetrievedAt} articleCount={outline.articleCount} onlyArticles={outline.onlyArticles} words={wordCount(outline.sections)} />
      <div className="constitution-reader-layout">
        <ConstitutionGuide country={constitution.name} slug={constitution.slug} entries={guide.entries} topics={guide.topics} topicCount={guide.topicCount} />
        <ConstitutionReaderBody sections={outline.sections} />
        <ConstitutionMargin slug={constitution.slug} stops={guide.stops} parts={guide.parts} labels={labels} />
      </div>
    </div>
  );
}

function wordCount(sections: readonly RenderableSection[]): number {
  return sections.reduce((sum, { html }) => sum + (html.replace(/<[^>]*>/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)?.length ?? 0), 0);
}

function DocumentFacts({ constitution: { constituteProjectId, year, yearUpdated }, sourceRetrievedAt, articleCount, onlyArticles, words }: {
  constitution: Pick<ConstitutionDetail, "constituteProjectId" | "year" | "yearUpdated">;
  sourceRetrievedAt: string | null;
  articleCount: number;
  onlyArticles: boolean;
  words: number;
}) {
  const composite = constitutionDocumentContext(constituteProjectId ?? "", year, yearUpdated).documentNature === "publisher-composite-collection";
  const amended = yearUpdated !== null && yearUpdated !== year ? yearUpdated : null;
  return (
    <div className="constitution-facts">
      <StatPairs>
        {composite ? (
          <StatPair label="Texts dated" value={`${year} to ${yearUpdated}`} note="A collection of laws, put together by Constitute" />
        ) : (
          <>
            <StatPair label="Enacted" value={year} absence="Unknown" />
            <StatPair label="Last amendment in this text" value={amended} absence={year === null ? "Unknown" : "None recorded"} />
          </>
        )}
        {articleCount > 0 ? <StatPair label={onlyArticles ? "Articles" : "Numbered provisions"} value={formatPublicNumber(articleCount)} /> : null}
        <StatPair label="Length" value={`${formatPublicNumber(words)} words`} />
      </StatPairs>
      <div className="constitution-facts__source source-line-bar">
        <span>
          English text from the{" "}
          <a
            href={constituteProjectId ? `https://www.constituteproject.org/constitution/${encodeURIComponent(constituteProjectId)}` : "https://www.constituteproject.org/"}
            target="_blank"
            rel="noopener noreferrer"
          >
            Constitute Project
          </a>{" "}
          (Elkins, Ginsburg &amp; Melton), CC BY-NC 3.0. <SourceDot source="constitute_project" retrievedAt={sourceRetrievedAt} />
        </span>
        <InfoNote label="About these counts">
          <p>
            {articleCount > 0 ? (onlyArticles ? "Articles are counted by Civica from the headings. " : "Numbered provisions (articles, sections, and the like) are counted by Civica. ") : null}
            Word length is counted by Civica in this text.
          </p>
        </InfoNote>
      </div>
    </div>
  );
}

const SECTION_CLASS: Readonly<Record<SectionKind, string>> = {
  part: ` class="constitution-section--part"`,
  heading: ` class="constitution-section--heading"`,
  number: ` class="constitution-section--number"`,
  text: "",
};

/**
 * The reading column's sections as one HTML string. Each section's `html`
 * already crossed the server-side constitution-html/v1 boundary; the only
 * markup added here is the outer `<section>` with its navigation DOM id
 * (`sec-…`, restricted to `[A-Za-z0-9-]` by `constitutionSectionDomId`) and
 * a class for how it opens. One string keeps a 1,000-section constitution
 * from repeating per-section element overhead in the page and its payload.
 */
export function constitutionBodyHtml(
  sections: ReadonlyArray<RenderableSection>,
): string {
  let html = "";
  for (const section of sections) {
    html += `<section id="${section.domId}"${SECTION_CLASS[section.kind]}>${section.html}</section>`;
  }
  return html;
}

/** The reading body; navigation focus comes from `ConstitutionHashFocus`. */
export function ConstitutionReaderBody({
  sections,
}: {
  sections: ReadonlyArray<RenderableSection>;
}) {
  return (
    <div>
      <article
        className="constitution-reader-body"
        dangerouslySetInnerHTML={{ __html: constitutionBodyHtml(sections) }}
      />
      <ConstitutionHashFocus />
    </div>
  );
}
