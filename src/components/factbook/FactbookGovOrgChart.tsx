import { FigureSection } from "@/components/editorial/FigureSection";
import { SourceDot } from "@/components/SourceDot";
import { BRANCH_COLORS, CHART_NEUTRAL, formatChartValue } from "@/lib/charts";
import {
  formatRosterDate,
  getCabinetRosterProvenance,
} from "@/lib/factbook/cabinet-roster-provenance";
import type { GovBranch, GovBranchKind, GovChamber, GovRole, GovStructure } from "@/lib/factbook/gov-org-chart";
import { inSentence } from "@/lib/text/place-in-sentence";
import "./gov-chart.css";

const BRANCH_COLOR: Readonly<Record<GovBranchKind, string>> = {
  executive: BRANCH_COLORS.executive,
  legislative: BRANCH_COLORS.legislative,
  judicial: BRANCH_COLORS.judicial,
  other: CHART_NEUTRAL,
};

/** "Frank-Walter Steinmeier is President of Germany, and Friedrich Merz is Federal Chancellor". */
export function headsFinding({ branches }: GovStructure): string | null {
  const heads = (branches.find(({ kind }) => kind === "executive")?.roles ?? []).filter((role) => role.rank === 0 && role.holderName);
  const said = heads.slice(0, 2).map(({ holderName, title }) => `${holderName} is ${/^Head of (?:State|Government)/.test(title) ? title.toLowerCase() : title}`);
  return said.length > 0 ? said.join(", and ") : null;
}

/**
 * The institutions on record, a column for each branch: who leads them, and
 * the chambers with their size. The full cabinet stands under Leaders. Only
 * what a record holds is shown: a post without a name says so, and nothing
 * here claims who appoints whom.
 */
export async function FactbookGovOrgChart({ chart, countryName, retrievedAt }: {
  chart: GovStructure;
  countryName: string;
  /** The day Civica last read this country's officeholders from Wikidata. */
  retrievedAt?: string | null;
}) {
  const roster = chart.hasRosterOffices && chart.executiveBodyId ? await getCabinetRosterProvenance({ executiveBodyId: chart.executiveBodyId }) : null;
  const updated = formatRosterDate(roster?.rosterUpdated ?? null);
  return (
    <FigureSection
      title={headsFinding(chart) ?? `The institutions of ${inSentence(countryName)} on record`}
      notes={
        <>
          <p>{chart.officeholderCount} {chart.officeholderCount === 1 ? "person is" : "people are"} on record in an office today. The line over each column has the colour of its branch.</p>
          {chart.hasUnsourcedOffices ? <p>Some offices are older Civica records without a cited source.</p> : null}
        </>
      }
      source={
        <>
          Heads of state and government: Wikidata <SourceDot source="wikidata" retrievedAt={retrievedAt} />
          {roster?.hasRosterRows ? (
            <>
              . Other posts: CIA World Leaders, {updated ? `roster of ${updated}` : "roster date not recorded"}{" "}
              <SourceDot source="cia_world_leaders" retrievedAt={roster.retrievedAt} upstreamVintage={roster.rosterUpdated ? `Roster last updated ${roster.rosterUpdated}` : null} />
            </>
          ) : null}
        </>
      }
    >
      <div className="branches">
        {chart.branches.map((branch) => <Branch key={branch.kind} branch={branch} />)}
      </div>
    </FigureSection>
  );
}

function Branch({ branch: { kind, label, roles, chambers, summary } }: { branch: GovBranch }) {
  const leading = roles.filter(({ rank }) => rank < 2);
  const members = roles.filter(({ rank }) => rank === 2);
  const named = members.filter(({ holderName }) => holderName);
  const vacant = members.filter(({ holderName }) => !holderName);
  return (
    <section className="branch" style={{ "--branch": BRANCH_COLOR[kind] } as React.CSSProperties}>
      <h4>{label}</h4>
      {summary ? <p className="branch__summary">{summary}</p> : null}
      <ul>
        {leading.map((role) => <Post key={role.id} role={role} />)}
        {chambers.map((chamber) => <ChamberPost key={chamber.id} chamber={chamber} />)}
        {named.length > 0 ? (
          <li><a href="#leaders">{named.length} more {named.length === 1 ? "post" : "posts"}, listed under Leaders</a></li>
        ) : null}
        {vacant.length > 0 ? (
          <li>
            <span>Vacant or not recorded</span>
            {vacant.map(({ title }) => title).join(", ")}
          </li>
        ) : null}
      </ul>
    </section>
  );
}

function Post({ role: { title, holderName, sinceYear, party } }: { role: GovRole }) {
  const more = [party, sinceYear ? `since ${sinceYear}` : null].filter(Boolean).join(", ");
  return (
    <li>
      <span>{title}</span>
      {holderName ? <b>{holderName}</b> : "Vacant or not recorded"}
      {more ? <span>{more}</span> : null}
    </li>
  );
}

function ChamberPost({ chamber: { name, chamberLabel, totalSeats, roles } }: { chamber: GovChamber }) {
  const more = [chamberLabel, totalSeats === undefined ? null : `${formatChartValue(totalSeats)} seats`].filter(Boolean).join(", ");
  return (
    <li>
      <b>{name}</b>
      {more ? <span>{more}</span> : null}
      {roles.map(({ id, title, holderName }) => <span key={id}>{title}: {holderName ?? "vacant or not recorded"}</span>)}
    </li>
  );
}
