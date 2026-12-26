import type { Metadata } from "next";

import leaderRelease from "../../../../data/leaders-directory-release.v1.json";
import { TenureOverview } from "@/components/charts/time";
import { PageHeader } from "@/components/PageHeader";
import { SourceDot } from "@/components/SourceDot";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { InfoNote } from "@/components/sources/InfoNote";
import { WorldLeadersDirectoryClient } from "@/components/leaders/WorldLeadersDirectoryClient";
import {
  getWorldLeadersDirectory,
} from "@/lib/leaders/query";
import {
  leaderDirectoryCountSummary,
  leaderDirectoryEntries,
  leadersOnce,
  recentHalf,
  type LeaderDirectoryRow,
} from "@/lib/leaders/directory";
import { getHeadsLists } from "@/lib/factbook/heads-lists";
import { alsoOf, ciaNames, contestedInWords, lapsedInWords, lapsedPosts, outdatedInWords, POST_WORDS, startInPost, topPosts, underGivenNames } from "@/lib/country/top-posts";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { calendarDate } from "@/lib/elections/date-status";
import { joinWords } from "@/lib/charts/words";
import { stripUndefined } from "@/lib/data/strip-undefined";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { Notice, EmptyState } from "@/components/editorial/Notice";
import directory from "@/lib/jurisdictions/directory.generated.json";
import "@/app/styles/routes/politics.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "World leaders",
  description:
    "Who is head of state and head of government in each country, and since when, with the source of each entry.",
  alternates: { canonical: "https://civicaatlas.org/leaders" },
};

export default async function WorldLeadersDirectoryPage() {
  let rows: LeaderDirectoryRow[] = [];
  let factbook: Awaited<ReturnType<typeof getFactbookGovernmentTexts>> = new Map();
  let headsLists: Awaited<ReturnType<typeof getHeadsLists>> = new Map();
  let available = false;
  const publicationReady = leaderRelease.publicationStatus === "ready";
  if (publicationReady) {
    try {
      [rows, factbook, headsLists] = await Promise.all([getWorldLeadersDirectory(), getFactbookGovernmentTexts(), getHeadsLists()]);
      available = true;
    } catch (error) {
      // A failed read aborts the cached render (PLT-033). Without a configured
      // database the shell distinguishes an outage from a zero-row result.
      rethrowDatabaseFailure(error);
    }
  }
  const today = calendarDate(new Date());
  const read = [...Map.groupBy(rows, ({ jurisdictionId }) => jurisdictionId)].map(([id, own]) => {
    const government = factbook.get(id)?.government;
    const posts = topPosts(own.map((row) => ({ ...row, partyName: null, endDate: null, isCurrent: true })), government, today, headsLists.get(own[0].jurisdictionSlug) ?? null);
    return { id, slug: own[0].jurisdictionSlug, name: own[0].jurisdictionName, posts, named: ciaNames(posts), lapsed: lapsedPosts(posts, government, today) };
  });
  const named = new Map(read.map(({ slug, named: names }) => [slug, names]));
  // Somebody whose term is over leads nobody: the country is named under the list instead.
  const lapsed = read.filter((place) => place.lapsed.length > 0);
  const older = new Map(read.flatMap(({ id, posts }) => (posts.head_of_state?.outdated ? [[id, posts.head_of_state.outdated] as const] : [])));
  const jurisdictionOf = new Map(read.map(({ id, slug }) => [slug, id]));
  const postsOf = new Map(read.map(({ id, posts }) => [id, posts]));
  const given = [...Map.groupBy(rows, ({ jurisdictionId }) => jurisdictionId)].flatMap(([id, own]) => underGivenNames(own, postsOf.get(id)!, { councils: false }));
  const inOffice = given.filter(({ jurisdictionId, officeType }) => !(officeType === "head_of_government" && older.has(jurisdictionId)) && !lapsed.some((place) => place.id === jurisdictionId && place.lapsed.some(({ type }) => type === officeType)));
  const counts = leaderDirectoryCountSummary(inOffice);
  const postOf = ({ jurisdictionId, officeType }: Pick<LeaderDirectoryRow, "jurisdictionId" | "officeType">) => postsOf.get(jurisdictionId)?.[officeType] ?? null;
  const entries = leaderDirectoryEntries(inOffice, (row) => startInPost(postOf(row), row), (row) => Boolean(postOf(row)?.other)).map((entry) => {
    const otherwise = [...new Set(named.get(entry.jurisdictionSlug)?.filter(({ type }) => entry.offices.some((office) => office.type === type)).map(({ words }) => words) ?? [])];
    const jurisdictionId = jurisdictionOf.get(entry.jurisdictionSlug) ?? "";
    for (const { type } of entry.offices) {
      const post = postOf({ jurisdictionId, officeType: type });
      const contested = post && contestedInWords(post, POST_WORDS[type]);
      if (contested) otherwise.push(contested);
      const also = alsoOf(postsOf.get(jurisdictionId)!, type);
      if (also) otherwise.push(also);
    }
    const outdated = entry.offices.some(({ type }) => type === "head_of_state") ? older.get(jurisdictionId) : undefined;
    if (outdated) otherwise.push(outdatedInWords(outdated));
    return otherwise.length > 0 ? { ...entry, otherwise: [...new Set(otherwise)] } : entry;
  });
  const contradicted = [...named.values()].filter((posts) => posts.length > 0).length;
  const leaders = leadersOnce(entries);
  const disputed = entries.filter(({ offices }) => offices.every((office) => office.disputed)).length;
  const datedByFactbook = entries.some(({ offices }) => offices.some(({ byFactbook }) => byFactbook));
  const listRead = read.flatMap(({ posts }) => Object.values(posts).flatMap((post) => post?.list?.readOn ?? post?.refuted?.readOn ?? [])).sort().at(-1);
  const starts = leaders.flatMap(({ since }) => since ?? []);
  const half = recentHalf(starts);
  const readOn = entries.map(({ sourceRetrievedAt }) => sourceRetrievedAt).sort().at(-1);

  return (
    <>
      <PageHeader
        title="World leaders"
        display
        description={
          publicationReady && available
            ? `Heads of state and heads of government in ${counts.jurisdictions.toLocaleString("en")} countries and areas, with each office’s title and the date they took it.`
            : "Heads of state and heads of government, with each office’s title and the date they took it."
        }
      />
      <div className="page politics">
        {!publicationReady ? (
          <Notice tone="warning">
            <p>
              This page is paused while Civica checks its records of who is in office. It does not show the older list as if it were current.
            </p>
          </Notice>
        ) : !available ? (
          <Notice tone="warning">
            <p>The list of leaders is temporarily unavailable. This does not mean that countries have no leaders.</p>
          </Notice>
        ) : entries.length === 0 || !readOn ? (
          <EmptyState title="No current leaders to show" />
        ) : (
          <>
            {half ? (
              <section className="politics-section politics-section--figure">
                <TenureOverview
                  headingLevel={2}
                  lead
                  arrival="on-load"
                  title={`${half.count} of the ${starts.length} leaders with a known start took office in ${half.year} or later`}
                  description="Each dot is one leader, placed at the year they took office."
                  notes={disputed > 0 ? <p>{disputed} more are listed below but not drawn, because the CIA names someone else in their post.</p> : undefined}
                  about={
                    <p>
                      The longest-serving are named. A person with two offices or several countries has a single dot, at the earliest date.
                    </p>
                  }
                  source={
                    <>
                      Source: <a href="https://www.wikidata.org/">Wikidata</a>, CC0. <SourceDot source="wikidata" retrievedAt={readOn} />
                      {datedByFactbook ? <> Some first days: CIA World Factbook, public domain. <SourceDot source="cia_factbook" retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} /></> : null}
                    </>
                  }
                  asOf={readOn.slice(0, 10)}
                  since={half.year}
                  people={leaders.map(({ id, name, place, since }) => ({ id, name, place, start: since ?? null }))}
                />
              </section>
            ) : null}
            <section className="politics-section">
              <SectionHeader
                title={
                  <>
                    All leaders{" "}
                    <InfoNote label="About this list">
                      <p>
                        These entries come from Wikidata, an openly edited database, as read on {formatPublicDate(readOn, "long")}, so someone who has since left office, or whose entry is out of date, can still appear.
                        {datedByFactbook ? " Where Wikidata gives only a year or no date, the row uses the CIA World Factbook’s date and says so." : null}
                      </p>
                      <p>
                        Names are spelled as in English Wikidata, with the leader&rsquo;s own language below where it differs. A leader of several
                        countries appears once for each. &ldquo;Acting&rdquo;, &ldquo;interim&rdquo; and &ldquo;caretaker&rdquo; appear only where the
                        source&rsquo;s title uses them, and shared offices are marked as co-leadership. If the source names several conflicting holders,
                        the office is left out. A missing name or date does not mean that a country has no leader.
                      </p>
                      {listRead ? <p>Dates beside the CIA&rsquo;s list of world leaders are the CIA&rsquo;s own. Source: <a href="https://www.cia.gov/resources/world-leaders/foreign-governments/">CIA World Leaders</a>, public domain. <SourceDot source="cia_world_leaders" retrievedAt={listRead} /></p> : null}
                    </InfoNote>
                  </>
                }
                dek={`Wikidata, read ${formatPublicDate(readOn, "long")}; entries may lag behind recent changes.${contradicted > 0 ? ` In ${contradicted} countries the CIA names someone else, noted on the row.` : ""}`}
              />
              <WorldLeadersDirectoryClient entries={stripUndefined(entries.map((entry) => ({ ...entry, iso2: iso2Of.get(entry.jurisdictionSlug) ?? undefined })))} />
              {lapsed.length > 0 ? (
                <div className="politics-notes prose-measure">
                  {lapsed.map((place) => <p key={place.id}>{place.name}: no {joinWords(place.lapsed.map(({ type }) => POST_WORDS[type]))} listed. {place.lapsed.map(lapsedInWords).join(" ")} No successor appears in Civica’s data.</p>)}
                </div>
              ) : null}
            </section>
          </>
        )}
      </div>
    </>
  );
}

const iso2Of = new Map(directory.rows.map(({ slug, iso2 }) => [slug, iso2]));
