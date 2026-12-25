import { IntentLink } from "@/components/IntentLink";

import { CountryFlag } from "@/components/CountryFlag";
import { SourceDot } from "@/components/SourceDot";
import { Tag } from "@/components/editorial/Tag";
import { getTopicLabel } from "@/lib/constitute/topics";
import type { ConstitutionSearchResult } from "@/lib/constitution/search-contract";
import { displayPassage } from "@/lib/constitution/search-display";
import { constitutionReaderPath } from "@/lib/constitution/slugs";

function documentDate({ documentNature, year, yearUpdated, dateLabel }: ConstitutionSearchResult["constitution"]): string | null {
  if (documentNature === "publisher-composite-collection") {
    return year && yearUpdated ? `Constitute composite collection, texts dated ${year}–${yearUpdated}` : "Constitute composite collection";
  }
  return dateLabel || null;
}

/** Topics beyond these are on the passage's own page. */
const TOPICS = 4;

/** One passage that matches: whose it is, the article it stands in, and the words around the match. */
export function ConstitutionPassageCard({ result: { passageId, jurisdiction, constitution, passage, provenance, readerUrl, citationUrl } }: { result: ConstitutionSearchResult }) {
  const headingId = `constitution-passage-${passageId.replace(/[^a-zA-Z0-9_-]+/g, "-")}`;
  const date = documentDate(constitution);
  const { title, within, excerpt } = displayPassage(passage);
  // "Chapter II" alone says nothing: what Constitute says the passage is about tells it apart.
  const about = /^(?:chapter|title|part|section)\s+[\dIVXLC]+$/i.test(title) ? passage.topicKeys.slice(0, 2).map(getTopicLabel).join(", ") : "";
  return (
    <article className="constitution-search-result" aria-labelledby={headingId}>
      <header>
        <h3 id={headingId}>
          <CountryFlag iso2={jurisdiction.iso2} size={18} decorative />
          {jurisdiction.name}
        </h3>
        {date ? <p>{date}</p> : null}
        {jurisdiction.disputed ? <Tag>Disputed jurisdiction</Tag> : null}
      </header>
      <div>
        <p className="constitution-search-result__article">
          <IntentLink href={readerUrl}>{title}</IntentLink>
          {within || about ? <span>{within ?? about}</span> : null}
        </p>
        {excerpt ? (
          <blockquote>
            {excerpt.map((segment, index) =>
              segment.highlighted ? <mark key={`${passageId}-${index}`}>{segment.text}</mark> : <span key={`${passageId}-${index}`}>{segment.text}</span>,
            )}
          </blockquote>
        ) : (
          <p>The words are in this heading.</p>
        )}
        <ul className="constitution-search-result__links">
          {passage.topicKeys.slice(0, TOPICS).map((topic) => (
            <li key={topic}><IntentLink href={constitutionReaderPath([jurisdiction.slug], { topic })}>Compare: {getTopicLabel(topic)}</IntentLink></li>
          ))}
          <li><IntentLink href={citationUrl}>Cite this passage</IntentLink></li>
          <li>
            <a href={provenance.sourceUrl} target="_blank" rel="noreferrer">{provenance.sourceName}</a>,{" "}
            <a href={provenance.termsUrl} target="_blank" rel="noreferrer">{provenance.licenseId}</a>{" "}
            <SourceDot source={provenance.sourceId} retrievedAt={provenance.retrievedAt} />
          </li>
        </ul>
      </div>
    </article>
  );
}
