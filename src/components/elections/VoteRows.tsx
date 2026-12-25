import { CountryFlag } from "@/components/CountryFlag";
import { DataValueState } from "@/components/DataValueState";
import { SourceDot } from "@/components/SourceDot";
import { BarCell } from "@/components/charts/distribution";
import { SeatBarCell } from "@/components/charts/power";
import { formatPublicDate } from "@/lib/i18n/presentation";
import type { ElectionCountry, ElectionResult, ElectionSource, PastElection } from "@/lib/elections/page-model";
import "./vote-rows.css";

/** Every dot on the page points at one shared description of its source. */
export const SOURCE_SCOPE = "elections";

export function ElectionSourceDot({ source }: { source: ElectionSource | null }) {
  return source ? <SourceDot {...source} legendScope={SOURCE_SCOPE} /> : null;
}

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

/**
 * One past vote to a line: when, where and for what, how many voted, and who
 * holds the seats. On a phone the seats go under the rest.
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
      {rows.map(({ id, country: at, type, date, source, chamber, system, turnout, results = [], related = [] }) => {
        const country = countries[at];
        const legislative = type === "legislative";
        const contests = [{ id, chamber, results }, ...related].flatMap((contest) => (contest.results?.length ? [{ ...contest, results: contest.results }] : []));
        return (
          <li key={id} data-source-dot-group>
            <span className="vote-rows__date">
              {date ? <time dateTime={date}>{formatPublicDate(date, withYear ? "short" : { month: "short", day: "numeric" })}</time> : "Day not on record"}{" "}
              <ElectionSourceDot source={sourceAt(source)} />
            </span>
            <span className="vote-rows__what">
              <span className="vote-rows__country">
                <CountryFlag iso2={country.iso2} size={20} decorative />
                <a href={`/country/${country.slug}`}>{country.name}</a>
              </span>
              <span className="vote-rows__kind">
                {legislative ? (chamber ?? "Legislature") : "President"}
                {system ? (
                  <>
                    , <a href={system.url}>{system.label}</a>
                  </>
                ) : null}
              </span>
            </span>
            <span className="vote-rows__turnout">
              {turnout ? (
                <BarCell value={turnout.percent} max={100}>
                  {turnout.percent}% <span className="vote-rows__unit">voted</span> <ElectionSourceDot source={sourceAt(turnout.source)} />
                </BarCell>
              ) : (
                <DataValueState status="missing" label="No turnout on record" />
              )}
            </span>
            <div className="vote-rows__seats">
              {contests.map((contest) => (
                <div key={contest.id}>
                  {contests.length > 1 && contest.chamber ? <span className="vote-rows__chamber">{contest.chamber}</span> : null}
                  <Seats id={contest.id} results={contest.results} />
                </div>
              ))}
              {contests.length === 0 ? <DataValueState status="missing" label={legislative ? "Seats by party not on record" : "Winner not on record"} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
