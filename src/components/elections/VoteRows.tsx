import { CountryFlag } from "@/components/CountryFlag";
import { DataValueState } from "@/components/DataValueState";
import { SourceDot } from "@/components/SourceDot";
import { BarCell } from "@/components/charts/distribution";
import { SeatBarCell } from "@/components/charts/power";
import { formatPublicDate } from "@/lib/i18n/presentation";
import type { ChamberContest, ElectionCountry, ElectionResult, ElectionSource, PastElection } from "@/lib/elections/page-model";
import { NOT_POPULAR } from "@/lib/elections/turnout";
import "./vote-rows.css";

/** Every dot on the page points at one shared description of its source. */
export const SOURCE_SCOPE = "elections";

export function ElectionSourceDot({ source }: { source: ElectionSource | null }) {
  return source ? <SourceDot {...source} legendScope={SOURCE_SCOPE} /> : null;
}

/** Said of this record alone: another publisher may give the seats of the chamber. */
const NO_RESULT = "No result by party in the election record";

const membersWere = ({ unelected }: Pick<ChamberContest, "unelected">) => (unelected ? "Members not elected" : "Members appointed");

/** Seats the source gives by party. Their sum is the width of the bar. */
function Seats({ id, results }: { id: string; results: readonly ElectionResult[] }) {
  return (
    <SeatBarCell
      chamber={{
        id,
        name: "Seats by party",
        total: results.reduce((sum, { seats }) => sum + seats, 0),
        parties: results.map(({ label, color, seats }, i) => ({ id: `${i} ${label}`, name: label, seats, color })),
      }}
    />
  );
}

/** A chamber and the rule that filled it, linked to the page that names the rule. */
const ChamberName = ({ chamber, system }: ChamberContest) => (
  <>
    {chamber ?? "Legislature"}
    {system ? (
      <>
        , <a href={system.url}>{system.label}</a>
      </>
    ) : null}
  </>
);

function Turnout({ turnout, turnoutElsewhere, indirect, source }: Pick<PastElection, "turnout" | "turnoutElsewhere" | "indirect"> & { source: ElectionSource | null }) {
  if (!turnout) {
    if (indirect) return <DataValueState status="not_applicable" reason={NOT_POPULAR} />;
    return turnoutElsewhere ? (
      <DataValueState status="not_observed" label="No separate turnout" reason="The recorded turnout belongs to the vote for the other chamber." />
    ) : (
      <DataValueState status="missing" label="No turnout on record" />
    );
  }
  return (
    <BarCell value={turnout.percent} max={100}>
      {turnout.percent}% <span className="vote-rows__unit">voted</span> <ElectionSourceDot source={source} />
    </BarCell>
  );
}

/**
 * One past vote to a line: when, where and for what, how many voted, and who
 * holds the seats. Where two chambers were elected on one day, each has its
 * own bar, under its own name and system. On a phone the seats go under the rest.
 */
export function VoteRows({
  rows,
  countries,
  sources,
  withYear = false,
}: {
  rows: readonly PastElection[];
  countries: readonly ElectionCountry[];
  sources: readonly ElectionSource[];
  /** Print the year, where no heading does. */
  withYear?: boolean;
}) {
  const sourceAt = (index: number | null) => (index === null ? null : sources[index]);
  return (
    <ul className="vote-rows">
      {rows.map(({ id, country: at, type, date, source, turnout, turnoutElsewhere, appointed, unelected, indirect, contests = [] }) => {
        const country = countries[at];
        const several = contests.length > 1;
        return (
          <li key={id} data-source-dot-group>
            <span className="vote-rows__date">
              {date ? <time dateTime={date}>{formatPublicDate(date, withYear ? "long" : { month: "long", day: "numeric" })}</time> : "Day not on record"}{" "}
              <ElectionSourceDot source={sourceAt(source)} />
            </span>
            <span className="vote-rows__what">
              <span className="vote-rows__country">
                <CountryFlag iso2={country.iso2} size={20} decorative />
                <a href={`/country/${country.slug}`}>{country.name}</a>
              </span>
              <span className="vote-rows__kind">{type !== "legislative" ? "President" : several ? "Legislature, two chambers" : contests[0] ? <ChamberName {...contests[0]} /> : "Legislature"}{indirect ? " (indirect)" : null}</span>
            </span>
            <span className="vote-rows__turnout">
              {appointed ? <DataValueState status="not_applicable" label={membersWere({ unelected })} reason="Nobody voted on this date." /> : <Turnout turnout={turnout} turnoutElsewhere={turnoutElsewhere} indirect={indirect} source={sourceAt(turnout?.source ?? null)} />}
            </span>
            <div className="vote-rows__seats">
              {contests.map((contest) => (
                <div key={contest.id}>
                  {several ? (
                    <span className="vote-rows__chamber">
                      <ChamberName {...contest} />
                    </span>
                  ) : null}
                  {contest.results?.length ? <Seats id={contest.id} results={contest.results} /> : !contest.appointed ? <DataValueState status="missing" label={NO_RESULT} /> : appointed ? null : membersWere(contest)}{" "}
                  {contest.seated ? <a href={`/country/${country.slug}#legislature`}>Its seats today</a> : null}
                </div>
              ))}
              {contests.length === 0 ? <DataValueState status="missing" label={type === "legislative" ? NO_RESULT : "No winner in the election record"} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
