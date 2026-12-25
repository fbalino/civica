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
  getCabinetRosterProvenance,
} from "@/lib/factbook/cabinet-roster-provenance";
import {
  buildOtherOfficeBranches,
  OFFICE_RANK,
  type OfficeStint,
  type PersonGroup,
  type PersonMedia,
} from "@/lib/factbook/leader-branches";
import { tenureFinding } from "@/lib/country/data-findings";
import { officeTitle } from "@/lib/country/leaders";
import { factbookNames, lapsedInWords, lapsedPosts, POST_WORDS, topPosts } from "@/lib/country/top-posts";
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
  const groups = groupByPerson(rows);
  // Soft-fails to null: a lookup outage drops the roster credit, never the
  // section, and never produces a claim about where the offices came from.
  const roster = await getCabinetRosterProvenance({ jurisdictionId });
  const rosterUpdated = formatRosterDate(roster?.rosterUpdated ?? null);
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
  const asOf = retrievedAt?.slice(0, 10) ?? null;
  const wikidata = <>Wikidata <SourceDot source="wikidata" retrievedAt={retrievedAt} /></>;

  const both = principals.length === 1 && principals[0].offices.length > 1;
  const finding = named.length > 0
    ? `The sources differ on who is ${joinWords(named.map(({ type }) => POST_WORDS[type]))}`
    : both ? `${principals[0].personName} is both head of state and head of government` : null;
  const otherNames = named.length > 0 ? <p>{named.map(({ words }) => words).join(" ")} The people shown are Wikidata&rsquo;s. <SourceDot source="cia_factbook" retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} /></p> : null;
  const ended = lapsed.length > 0 ? <Note>{lapsed.map(lapsedInWords).join(" ")} Nobody is on record in the post since. <SourceDot source="cia_factbook" retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} /></Note> : null;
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
                    <p>{start ? `In office since ${formatPublicDate(start, "long")}` : "No start date on record"}</p>
                    {born ? <p>{born}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </FigureSection>
      ) : null}
      {ended}

      {branches.length > 0 ? (
        <FigureSection
          title={roster?.hasRosterRows ? "The cabinet and other posts" : "Other posts"}
          notes={
            <>
              {roster?.hasRosterRows ? <p>The roster gives no appointment dates, so none is shown.</p> : null}
              {!roster?.hasRosterRows && roster ? <p>These are older Civica records without a cited source.</p> : null}
              {rosterStale ? (
                <Notice tone="warning">
                  The roster for {countryName} was last updated {rosterUpdated}, more than a year ago. Recent changes may be missing.
                </Notice>
              ) : null}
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
          <Unfold when="narrow" closedLabel={`Show the ${branches.reduce((sum, { rows: posts }) => sum + posts.length, 0)} names and posts`} openLabel="Fold the names and posts">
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

const officeOf = (offices: readonly OfficeStint[]) => (offices.length > 1 ? "Head of state and government" : titleCaseTitle(officeTitle(offices[0].officeName, offices[0].officeType)));
/** The first of the days a person took one of these offices. */
const startOf = (offices: readonly OfficeStint[]) => offices.flatMap(({ startDate }) => (startDate ? [startDate.slice(0, 10)] : [])).sort()[0] ?? null;
