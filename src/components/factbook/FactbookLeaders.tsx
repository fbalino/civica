import { Unfold } from "@/components/almanac/Unfold";
import { TenureTimeline } from "@/components/charts/time";
import { NameList } from "@/components/country/NameList";
import { FigureSection } from "@/components/editorial/FigureSection";
import { Notice, Note } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import { LeaderPortrait } from "@/components/factbook/LeaderPortrait";
import { getLeaderTimeline } from "@/lib/db/queries-government";
import {
  isCabinetRosterStale,
  publishedTermStartDate,
} from "@/lib/factbook/cabinet-roster";
import {
  formatRosterDate,
  type CabinetRosterProvenance,
} from "@/lib/factbook/cabinet-roster-provenance";
import {
  buildOtherOfficeBranches,
  OFFICE_RANK,
  type OfficeStint,
  type PersonGroup,
  type PersonMedia,
} from "@/lib/factbook/leader-branches";
import { tenureFinding } from "@/lib/country/data-findings";
import { writtenDate } from "@/lib/country/dates";
import { highestOf, isOvertaken, officeTitle, partyInOffice, rosterBefore, sharedTitle } from "@/lib/country/leaders";
import { factbookNames, lapsedInWords, lapsedPosts, outdatedInWords, POST_WORDS, startInPost, topPosts, type TopPost, type TopPosts } from "@/lib/country/top-posts";
import { calendarDate } from "@/lib/elections/date-status";
import { joinWords } from "@/lib/charts/words";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { titleCaseTitle } from "@/lib/text/title-case";
import "./leaders.css";

/*
 * What the records hold, so that nothing here is made up:
 * - Wikidata: heads of state and government, nearly all with the day they
 *   started; a portrait and a birthdate for most; a party for a few.
 * - CIA World Leaders: the cabinet and other posts, without any appointment
 *   date (DAT-037). Its stored dates are the days a roster was read and are
 *   never shown as time in office; the roster's own date stands beside it.
 * No record holds the day a term ended, so this is who holds office now.
 */

type LeaderRow = Awaited<ReturnType<typeof getLeaderTimeline>>[number];

interface FactbookLeadersProps {
  jurisdictionId: string;
  countryName: string;
  countrySlug: string;
  /** The day Civica last read this country's officeholders from Wikidata. Time in office is counted to it. */
  retrievedAt?: string | null;
  /** The Factbook's lines on the two highest posts, to read beside the record. */
  factbook: unknown;
  /** The roster of the other posts. Null where there is none, or it could not be read: then nothing is said of where they come from. */
  roster: CabinetRosterProvenance | null;
  /** A route-level prefetch preserves an outage separately from an empty roster. */
  initialRows?: LeaderRow[] | null;
}

/** "Photo: name, license, Wikimedia Commons", as much of it as is on record. */
function portraitCredit({ photoCredit, photoLicense }: PersonMedia): string {
  return `Photo: ${[photoCredit === "Wikimedia Commons" ? null : photoCredit, photoLicense, "Wikimedia Commons"].filter(Boolean).join(", ")}`;
}

function groupByPerson(rows: LeaderRow[]): PersonGroup[] {
  const groupMap = new Map<string, PersonGroup>();
  for (const row of rows) {
    let group = groupMap.get(row.personName);
    if (!group) {
      group = {
        personName: row.personName,
        isCurrent: false,
        stints: [],
        media: {
          photoUrl: row.photoUrl ?? null,
          dateOfBirth: row.dateOfBirth ?? null,
          photoLicense: row.photoLicense ?? null,
          photoCredit: row.photoCredit ?? null,
        },
      };
      groupMap.set(row.personName, group);
    }
    // A later row for the same person may carry the media the first didn't.
    if (!group.media.photoUrl && row.photoUrl) group.media.photoUrl = row.photoUrl;
    if (!group.media.dateOfBirth && row.dateOfBirth)
      group.media.dateOfBirth = row.dateOfBirth;
    if (!group.media.photoLicense && row.photoLicense)
      group.media.photoLicense = row.photoLicense;
    if (!group.media.photoCredit && row.photoCredit)
      group.media.photoCredit = row.photoCredit;
    if (row.isCurrent) group.isCurrent = true;
    group.stints.push({
      officeName: row.officeName,
      officeType: row.officeType,
      partyName: row.partyName,
      partyColor: row.partyColor,
      // Roster offices are undated listings; never show a stored date as tenure.
      startDate: publishedTermStartDate(row.officeType, row.startDate),
      endDate: publishedTermStartDate(row.officeType, row.endDate),
      isCurrent: row.isCurrent ?? false,
    });
  }
  return [...groupMap.values()];
}

export async function FactbookLeaders({
  jurisdictionId,
  countryName,
  countrySlug,
  retrievedAt,
  factbook,
  roster,
  initialRows,
}: FactbookLeadersProps) {
  let rows: LeaderRow[];
  if (initialRows === null) {
    return (
      <Notice tone="warning">
        Leadership records are temporarily unavailable. That does not mean that
        {" "}{countryName} has no current officeholders.
      </Notice>
    );
  }
  if (initialRows !== undefined) {
    rows = initialRows;
  } else {
    try {
      rows = await getLeaderTimeline(jurisdictionId);
    } catch (error) {
      // A failed read aborts the cached render (PLT-033).
      rethrowDatabaseFailure(error);
      return (
        <Notice tone="warning">
          Leadership records are temporarily unavailable. That does not mean
          that {countryName} has no current officeholders.
        </Notice>
      );
    }
  }
  if (rows.length === 0) {
    return (
      <Note>
        No sourced record of who holds office in {countryName} is on file yet.
        That does not mean that it has no government.
      </Note>
    );
  }

  // The Factbook sometimes names another person for a post. Neither is chosen: both names stand, as on the country's first page.
  const today = calendarDate(new Date());
  const posts = topPosts(rows, factbook, today);
  const named = factbookNames(posts);
  // Somebody whose term is over is no longer in office, and nobody on record followed.
  const lapsed = lapsedPosts(posts, factbook, today);
  const highest = highestOf(Object.values(posts));
  /** A post Wikidata gives to a body, where the Factbook names a person: that person stands here, under the Factbook's name. */
  const bodies = (Object.keys(posts) as TopPost[]).flatMap((type) => (posts[type]?.body ? [{ type, body: posts[type].body, holder: posts[type].holder }] : []));
  const outdated = posts.head_of_state?.outdated;
  const groups = groupByPerson(
    [
      ...bodies.map(({ type, holder }): LeaderRow => ({ personName: holder.person, officeName: holder.post, officeType: type, partyName: null, partyColor: null, startDate: holder.since, endDate: null, isCurrent: true, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null })),
      ...rows.filter((row) => !(row.isCurrent && row.officeType === "head_of_government" && outdated) && !(row.isCurrent && bodies.some(({ type, body }) => type === row.officeType && body === row.personName)) && !(row.isCurrent && isOvertaken(row, highest, roster?.rosterUpdated ?? null))),
    ].map((row) => readTop(row, posts)),
  );
  const rosterUpdated = formatRosterDate(roster?.rosterUpdated ?? null);
  const before = rosterBefore(posts.head_of_government, roster?.hasRosterRows ? roster.rosterUpdated : null);
  const rosterStale = Boolean(roster?.hasRosterRows && isCabinetRosterStale(roster.rosterUpdated));

  // One person can hold both of the highest offices.
  const principals = groups
    .flatMap(({ personName, stints, media }) => {
      const offices = stints
        .filter(({ isCurrent, officeType }) => isCurrent && (officeType === "head_of_state" || officeType === "head_of_government") && !lapsed.some(({ type }) => type === officeType))
        .sort((a, b) => (OFFICE_RANK[a.officeType] ?? 99) - (OFFICE_RANK[b.officeType] ?? 99));
      return offices.length > 0 ? [{ personName, offices, media }] : [];
    })
    .sort((a, b) => (OFFICE_RANK[a.offices[0].officeType] ?? 99) - (OFFICE_RANK[b.offices[0].officeType] ?? 99));
  const people = principals.map(({ personName, offices }) => ({
    id: personName,
    name: personName,
    office: officeOf(offices),
    start: startOf(offices),
  }));
  const dated = people.flatMap(({ name, start }) => (start ? [{ name, start }] : []));
  const branches = buildOtherOfficeBranches(groups);
  const otherPosts = branches.reduce((sum, { rows: own }) => sum + own.length, 0);
  const asOf = retrievedAt?.slice(0, 10) ?? null;
  const datedByFactbook = Object.values(posts).some((post) => post?.datedBy === "cia" && post.source === "wikidata");
  const factbookDot = <SourceDot source="cia_factbook" retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} />;
  const wikidata = bodies.length > 0
    ? <>{postNames(bodies.map(({ type }) => type))}: CIA World Factbook {factbookDot}{principals.length > 1 ? <>. Others: Wikidata <SourceDot source="wikidata" retrievedAt={retrievedAt} /></> : null}</>
    : <>Wikidata <SourceDot source="wikidata" retrievedAt={retrievedAt} />{datedByFactbook ? <>, with a first day from the CIA World Factbook {factbookDot}</> : null}</>;

  const both = principals.length === 1 && principals[0].offices.length > 1;
  const finding = named.length > bodies.length
    ? `The sources differ on who is ${joinWords(named.map(({ type }) => POST_WORDS[type]))}`
    : both ? `${principals[0].personName} is both head of state and head of government` : null;
  const otherNames = named.length > 0 ? <p>{[...new Set(named.map(({ words }) => words))].join(" ")} {bodies.length === 0 ? "The people shown are Wikidata\u2019s. " : null}<SourceDot source="cia_factbook" retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} /></p> : null;
  const ended = lapsed.length > 0 ? <Note>{lapsed.map(lapsedInWords).join(" ")} Nobody is on record in the post since. <SourceDot source="cia_factbook" retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} /></Note> : null;
  const older = outdated ? <Note>{outdatedInWords(outdated)} <SourceDot source={outdated.source === "cia" ? "cia_factbook" : "wikidata"} retrievedAt={outdated.source === "cia" ? CIA_FACTBOOK_RETRIEVED_AT : retrievedAt} /></Note> : null;
  const download = <a href={`/api/countries/${encodeURIComponent(countrySlug)}/leaders`} download>Download officeholder rows, current and former, as JSON</a>;
  const portraitOf = ({ personName, offices, media }: (typeof principals)[number]) => (
    <LeaderPortrait photoFile={media.photoUrl} personName={personName} office={officeOf(offices)} credit={media.photoUrl ? portraitCredit(media) : null} />
  );
  const moreOf = ({ offices, media }: (typeof principals)[number]) => {
    const party = offices.find(({ partyName }) => partyName)?.partyName;
    return { party, born: media.dateOfBirth ? `Born ${formatPublicDate(media.dateOfBirth, "long")}` : null };
  };

  return (
    <>
      {asOf && principals.length > 0 && dated.length === people.length ? (
        <TenureTimeline
          beside
          title={finding ?? tenureFinding(dated) ?? ""}
          description={<>{otherNames}<p>Each bar runs from the day the present term began to the day the record was read.</p></>}
          people={principals.map((principal, i) => {
            const { party, born } = moreOf(principal);
            return { ...people[i], portrait: portraitOf(principal), more: party || born ? <>{party}{party && born ? <br /> : null}{born}</> : undefined };
          })}
          asOf={asOf}
          source={<>{wikidata}. Portraits: Wikimedia Commons, only where one is free to use. {download}</>}
        />
      ) : principals.length > 0 ? (
        // Without every start date the bars would leave somebody out.
        <FigureSection
          title={finding ?? (principals.length > 1 ? "Head of state and head of government" : officeOf(principals[0].offices))}
          notes={otherNames ?? undefined}
          source={<>{wikidata}. Portraits: Wikimedia Commons, only where one is free to use. {download}</>}
        >
          <ul className="lead-principals">
            {principals.map((principal) => {
              const { party, born } = moreOf(principal);
              const start = startOf(principal.offices);
              return (
                <li key={principal.personName}>
                  {portraitOf(principal)}
                  <div>
                    <p>{officeOf(principal.offices)}</p>
                    <h4>{principal.personName}</h4>
                    {party ? <p>{party}</p> : null}
                    <p>{start ? `In office since ${writtenDate(start)}` : "No start date on record"}</p>
                    {born ? <p>{born}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </FigureSection>
      ) : null}
      {ended}
      {older}

      {branches.length > 0 ? (
        <FigureSection
          title={otherPosts === 1 ? "Another post on record" : roster?.hasRosterRows ? "The cabinet and other posts" : "Other posts"}
          notes={
            <>
              {roster?.hasRosterRows ? <p>The roster gives no appointment dates, so none is shown.</p> : null}
              {!roster?.hasRosterRows && roster ? <p>These are older Civica records without a cited source.</p> : null}
              {rosterStale ? (
                <Notice tone="warning">
                  The roster for {countryName} was last updated {rosterUpdated}, more than a year ago. Recent changes may be missing.{before ? ` ${before}` : null}
                </Notice>
              ) : before ? <p>The roster is of {rosterUpdated}. {before}</p> : null}
            </>
          }
          source={
            roster?.hasRosterRows ? (
              <>
                CIA World Leaders{rosterUpdated ? `, roster of ${rosterUpdated}` : ""}{" "}
                <SourceDot source="cia_world_leaders" retrievedAt={roster.retrievedAt} upstreamVintage={roster.rosterUpdated ? `Roster last updated ${roster.rosterUpdated}` : null} />
              </>
            ) : undefined
          }
        >
          <Unfold when="narrow" closedLabel={otherPosts === 1 ? "Show the name and post" : `Show the ${otherPosts} names and posts`} openLabel="Fold the names and posts">
            {branches.map(({ label, rows: posts }) => (
              <div key={label} className="lead-branch">
                {branches.length > 1 ? <h4>{label}</h4> : null}
                <NameList people={posts.map(({ name, stint }) => ({ name, role: [titleCaseTitle(stint.officeName), stint.partyName].filter(Boolean).join(", ") }))} />
              </div>
            ))}
          </Unfold>
        </FigureSection>
      ) : null}
    </>
  );
}

/** "Head of state and head of government". */
function postNames(types: readonly TopPost[]): string {
  const words = joinWords(types.map((type) => POST_WORDS[type]));
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** One of the two highest posts with its start and its title as every page reads them. Co-holders share a title, and a stored first of January can mean a year. */
function readTop(row: LeaderRow, posts: TopPosts): LeaderRow {
  const post = row.isCurrent && (row.officeType === "head_of_state" || row.officeType === "head_of_government") ? posts[row.officeType] : null;
  if (!post) return row;
  return { ...row, startDate: startInPost(post, row).since, officeName: post.each ? sharedTitle(row.officeName) : row.officeName, partyName: partyInOffice(row.partyName, row.startDate) };
}

const officeOf = (offices: readonly OfficeStint[]) => (offices.length > 1 ? "Head of state and government" : titleCaseTitle(officeTitle(offices[0].officeName, offices[0].officeType)));
/** The first of the days a person took one of these offices. */
const startOf = (offices: readonly OfficeStint[]) => offices.flatMap(({ startDate }) => (startDate ? [startDate.slice(0, 10)] : [])).sort()[0] ?? null;
