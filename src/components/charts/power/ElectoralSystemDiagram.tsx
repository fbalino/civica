import type { CSSProperties, ReactNode } from "react";

import { ChartFigure, type ChartTable, type FigureText } from "@/components/charts";
import { CHART_PARTY, formatChartValue, needsEdge, round2 } from "@/lib/charts";
import {
  DISTRICTS,
  highestAverages,
  joinDistricts,
  leader,
  majorityCount,
  mixedCount,
  PARTIES,
  SEATS,
  seatsUnder,
  total,
  VOTES,
  type ElectoralRule,
  type FinalCount,
  type Party,
  type Tally,
} from "./electoral";

export interface ElectoralSystemDiagramProps extends Pick<FigureText, "id" | "headingLevel" | "arrival" | "beside"> {
  rule: ElectoralRule;
}

const color = (party: Party) => CHART_PARTY[PARTIES.indexOf(party)];
/** A pale party gets the edge of power.css. */
const edged = (party: Party) => (needsEdge(color(party)) ? "" : undefined);
const paint = (party: Party) => ({ "--chart-mark": color(party) }) as CSSProperties;
/** The letter never starts a line of its own. */
const named = (party: Party) => `Party\u00a0${party}`;
const voters = total(VOTES);
const percent = (part: number, whole: number) => formatChartValue((part / whole) * 100, { digits: 0, unit: "%" });
const seatWord = (seats: number) => `${seats} ${seats === 1 ? "seat" : "seats"}`;
const seatList = (tally: Tally) => PARTIES.filter((party) => tally[party] > 0).map((party) => `${party} ${tally[party]}`).join(", ");

const LOST = "Faded parts are votes for candidates who did not win.";

interface Stage {
  name: string;
  /** What the rule does, one or two sentences. */
  rule: string;
  /** Heading of the counting stage. */
  heading: string;
  drawing: ReactNode;
  /** The counting stage in the table: a name, a figure per party, and the outcome. */
  rows: { step: string; tally: Tally; outcome: string }[];
  note?: string;
}

/**
 * From votes to seats under one electoral rule. Every rule counts the same
 * invented electorate, so the diagrams can be compared with each other. Votes
 * and seats are bars on one scale: where they differ, the rule did it.
 */
export function ElectoralSystemDiagram({ rule, ...frame }: ElectoralSystemDiagramProps) {
  const seats = seatsUnder(rule);
  const stage = STAGES[rule]();
  const top = leader(seats);
  const table: ChartTable = {
    columns: [{ label: "Step" }, ...PARTIES.map((party) => ({ label: named(party), numeric: true })), { label: "Outcome" }],
    rows: [
      { step: "All votes", tally: VOTES, outcome: `${formatChartValue(voters)} votes` },
      ...stage.rows,
      { step: "Seats", tally: seats, outcome: seatWord(SEATS) },
    ].map(({ step, tally, outcome }) => ({ id: step, cells: [step, ...PARTIES.map((party) => formatChartValue(round2(tally[party]), { digits: 0 })), outcome] })),
  };
  return (
    <ChartFigure
      {...frame}
      title={`${stage.name}: party\u00a0${top} gets ${percent(VOTES[top], voters)} of the votes and ${seats[top]} of ${SEATS} seats`}
      description={stage.rule}
      source={`${formatChartValue(voters)} invented ballots, the same for every rule.`}
      about={stage.note ? <p>{stage.note}</p> : undefined}
      table={table}
      dimOthers
      marks={PARTIES.map((party) => ({
        id: party,
        title: named(party),
        rows: [
          { label: "Votes", value: `${VOTES[party]} of ${formatChartValue(voters)}, ${percent(VOTES[party], voters)}` },
          { label: "Seats", value: `${seats[party]} of ${SEATS}, ${percent(seats[party], SEATS)}` },
        ],
      }))}
    >
      <div className="ballots-flow" aria-hidden="true">
        <div className="ballots-flow__heading">Votes</div>
        <ShareBar tally={VOTES} words={(party) => `${party} ${percent(VOTES[party], voters)}`} />
        <div className="ballots-flow__heading">{stage.heading}</div>
        {stage.drawing}
        <div className="ballots-flow__heading">Seats</div>
        <ShareBar tally={seats} at={0.8} divided words={(party) => `${party} ${seats[party]}`} />
      </div>
    </ChartFigure>
  );
}

/** A rule's name and what it makes of the ballots, for a line that unfolds into its diagram. */
export function ruleOutcome(rule: ElectoralRule): { name: string; outcome: string } {
  const seats = seatsUnder(rule);
  const top = leader(seats);
  return { name: STAGES[rule]().name, outcome: `${named(top)} gets ${seats[top]} of ${SEATS} seats` };
}

/** The rules in the order a reader meets them: one winner to a district first, then lists. */
const COMPARED: readonly { rule: ElectoralRule; gist: string }[] = [
  { rule: "block", gist: "Two districts, winner takes all five" },
  { rule: "plurality", gist: "Ten districts, most votes wins" },
  { rule: "two-round", gist: "Ten districts, a run-off if nobody has half" },
  { rule: "ranked", gist: "Ten districts, votes move to a second choice" },
  { rule: "mixed-parallel", gist: "Districts and lists, counted separately" },
  { rule: "mixed-compensatory", gist: "List seats compensate for the district results" },
  { rule: "list", gist: "One district, seats by share" },
];

export interface ElectoralSystemComparisonProps extends Pick<FigureText, "id" | "headingLevel" | "arrival" | "beside" | "lead"> {
  /** Where a page explains each rule. */
  hrefFor?(rule: ElectoralRule): string;
}

/**
 * The same invented ballots under every rule at once, seats beneath votes on
 * one scale. The opening of a page about electoral systems; one
 * `ElectoralSystemDiagram` for each rule then shows how it counts.
 */
export function ElectoralSystemComparison({ hrefFor, ...frame }: ElectoralSystemComparisonProps) {
  const results = COMPARED.map(({ rule, gist }) => ({ rule, gist, name: STAGES[rule]().name, seats: seatsUnder(rule) }));
  const top = leader(VOTES);
  const won = results.map(({ seats }) => seats[top]);
  return (
    <ChartFigure
      {...frame}
      title={`The same ballots give party\u00a0${top} anything from ${Math.min(...won)} to ${Math.max(...won)} of ${SEATS} seats`}
      description={`${formatChartValue(voters)} voters choose among three parties. Every line counts the same votes under a different rule, so the differences in seats come from the rule alone.`}
      source="These voters are invented. Civica worked out the seats."
      table={{
        columns: [{ label: "Rule" }, ...PARTIES.map((party) => ({ label: named(party), numeric: true }))],
        rows: [
          { id: "votes", cells: ["Share of the votes", ...PARTIES.map((party) => percent(VOTES[party], voters))] },
          ...results.map(({ rule, name, seats }) => ({ id: rule, cells: [name, ...PARTIES.map((party) => seatWord(seats[party]))] })),
        ],
      }}
      dimOthers
      marks={PARTIES.map((party) => ({
        id: party,
        title: named(party),
        rows: [{ label: "Votes", value: percent(VOTES[party], voters) }, ...results.map(({ name, seats }) => ({ label: name, value: seatWord(seats[party]) }))],
      }))}
    >
      <div className="ballots-rules">
        <div>
          <span className="ballots-rules__name"><b>Votes</b></span>
          <ShareBar tally={VOTES} words={(party) => `${party} ${percent(VOTES[party], voters)}`} />
        </div>
        {results.map(({ rule, gist, name, seats }, i) => (
          <div key={rule}>
            <RuleName href={hrefFor?.(rule)}>
              <span>{name}</span> <small>{gist}</small>
            </RuleName>
            <ShareBar tally={seats} divided at={round2((i + 1) / results.length)} words={(party) => `${party} ${seats[party]}`} />
          </div>
        ))}
      </div>
    </ChartFigure>
  );
}

const RuleName = ({ href, children }: { href?: string; children: ReactNode }) =>
  href ? <a className="ballots-rules__name" href={href}>{children}</a> : <span className="ballots-rules__name">{children}</span>;

/** One full-width bar. With `divided`, every seat is its own block. */
function ShareBar({ tally, words, at = 0, divided = false }: { tally: Tally; words(party: Party): string; at?: number; divided?: boolean }) {
  return (
    <div className="ballots-bar" style={{ "--at": at } as CSSProperties}>
      {PARTIES.filter((party) => tally[party] > 0).map((party) => (
        <div key={party} className="ballots-bar__part" data-mark={party} data-edge={edged(party)} style={{ ...paint(party), flexGrow: tally[party] }}>
          {divided ? Array.from({ length: tally[party] }, (_, i) => <i key={i} data-enter="grow" />) : <i data-enter="grow" />}
          <Ink party={party}>{words(party)}</Ink>
        </div>
      ))}
    </div>
  );
}

/** Text on a party's fill, in the ink the kit picks for that color. */
function Ink({ party, children }: { party: Party; children: ReactNode }) {
  return (
    <span className="chart-label ballots-ink" data-on-fill="" style={{ "--chart-fill": color(party) } as CSSProperties}>
      {children}
    </span>
  );
}

/** From the foot of a column: A, then C, with B hanging from the top, so that two finalists meet at half. */
const STACK: readonly Party[] = ["B", "C", "A"];

function Column({ tally, winner }: { tally: Tally; winner?: Party }) {
  return (
    <div className="ballots-column">
      {STACK.filter((party) => tally[party] > 0).map((party) => (
        <i key={party} data-mark={party} data-edge={edged(party)} data-enter="fade" data-lost={party === winner ? undefined : ""} style={{ ...paint(party), flexGrow: tally[party] }} />
      ))}
    </div>
  );
}

function Districts({ counts, seats = 1, half = false }: { counts: readonly { tallies: readonly Tally[]; winner: Party }[]; seats?: number; half?: boolean }) {
  return (
    <div className="ballots-districts" data-half={half ? "" : undefined}>
      {counts.map(({ tallies, winner }, i) => (
        <div key={i} className="ballots-district" style={{ "--at": round2(0.3 + (0.4 * i) / counts.length) } as CSSProperties}>
          <div className="ballots-district__columns">
            {tallies.map((tally, k) => <Column key={k} tally={tally} winner={k === tallies.length - 1 ? winner : undefined} />)}
          </div>
          <span>{seats === 1 ? winner : `${winner}, ${seatWord(seats)}`}</span>
        </div>
      ))}
    </div>
  );
}

const pluralityCounts = (tallies: readonly Tally[]) => tallies.map((tally) => ({ tallies: [tally], winner: leader(tally) }));

const districtRows = (tallies: readonly Tally[], outcome: (winner: Party) => string) =>
  tallies.map((tally, i) => ({ step: `District ${i + 1}`, tally, outcome: outcome(leader(tally)) }));

function majorityStage(name: string, heading: string, rule: string, note: string): Stage {
  const counts = DISTRICTS.map(majorityCount);
  const shown = ({ first, final, winner }: FinalCount) => ({ tallies: final ? [first, final] : [first], winner });
  return {
    name,
    rule,
    note: `The dashed line is half the vote. Where a district has two columns, the left one is its first count and the right one its last. ${LOST} ${note}`,
    heading,
    drawing: <Districts counts={counts.map(shown)} half />,
    rows: counts.flatMap(({ first, final, winner }, i) => [
      { step: `District ${i + 1}, first count`, tally: first, outcome: final ? "nobody has half" : named(winner) },
      ...(final ? [{ step: `District ${i + 1}, final count`, tally: final, outcome: named(winner) }] : []),
    ]),
  };
}

function mixedStage(compensate: boolean): Stage {
  const { districts, local, list } = mixedCount(compensate);
  return {
    name: compensate ? "Mixed-member proportional" : "Parallel voting",
    rule: compensate
      ? "Voters have a district vote and a list vote. Half the seats go to district winners. The list seats then top each party up to its share of all ten."
      : "Voters have a district vote and a list vote. Half the seats go to district winners. The other half are shared out from the lists, whatever happened in the districts.",
    heading: `Five districts give ${seatList(local)}, the lists give ${seatList(list)}`,
    note: `${LOST} Both votes are cast for the same party here. Real voters may split them.`,
    drawing: (
      <div className="ballots-tiers">
        <Districts counts={pluralityCounts(districts)} />
        <div className="ballots-list">
          <div className="ballots-list__seats">
            {PARTIES.flatMap((party) => Array.from({ length: list[party] }, (_, i) => (
              <i key={`${party}${i}`} data-mark={party} data-edge={edged(party)} style={paint(party)}><Ink party={party}>{party}</Ink></i>
            )))}
          </div>
          <span>{compensate ? "List seats, making up the difference" : "List seats, counted apart"}</span>
        </div>
      </div>
    ),
    rows: [
      ...districtRows(districts, named),
      { step: "District seats", tally: local, outcome: seatWord(total(local)) },
      { step: "List seats", tally: list, outcome: seatWord(total(list)) },
    ],
  };
}

function listStage(): Stage {
  const awards = highestAverages(VOTES, SEATS);
  const divisors = [1, 3, 5, 7];
  const won = (party: Party, nth: number) => awards.some((award) => award.party === party && award.nth === nth);
  return {
    name: "List proportional representation",
    rule: "The whole country is one district of ten seats. Each party’s votes are divided by 1, 3, 5 and so on, and the ten highest results win a seat each.",
    heading: "The ten highest averages",
    note: "This is the Sainte-Laguë method. The D’Hondt method divides by 1, 2, 3 and gives the same seats here. Many countries also set a minimum share of the vote.",
    drawing: (
      <div className="ballots-averages">
        <span />
        {divisors.map((divisor) => <span key={divisor}>÷{divisor}</span>)}
        {PARTIES.map((party) => (
          <div key={party}>
            <span>{party}</span>
            {divisors.map((divisor, i) => {
              const value = formatChartValue(VOTES[party] / divisor, { digits: 0 });
              return won(party, i + 1)
                ? <i key={divisor} data-mark={party} data-edge={edged(party)} style={paint(party)}><Ink party={party}>{value}</Ink></i>
                : <i key={divisor} data-lost="">{value}</i>;
            })}
          </div>
        ))}
      </div>
    ),
    rows: divisors.map((divisor, i) => ({
      step: `Votes divided by ${divisor}`,
      tally: { A: VOTES.A / divisor, B: VOTES.B / divisor, C: VOTES.C / divisor },
      outcome: `a seat for ${PARTIES.filter((party) => won(party, i + 1)).join(", ")}`,
    })),
  };
}

const STAGES: Record<ElectoralRule, () => Stage> = {
  plurality: () => {
    const tallies = DISTRICTS.map(({ votes }) => votes);
    return {
      name: "First past the post",
      rule: "The country is split into districts with one seat each. Whoever has the most votes in a district wins it, with or without half.",
      heading: "Ten districts, most votes wins",
      note: LOST,
      drawing: <Districts counts={pluralityCounts(tallies)} />,
      rows: districtRows(tallies, named),
    };
  },
  "two-round": () =>
    majorityStage(
      "Two rounds",
      "Ten districts, a second round where nobody has half",
      "One seat per district. A candidate with more than half the votes wins at once. Elsewhere the leading candidates meet in a second round.",
      "Party C’s voters turn to their second choice, mostly party B. In real run-offs some stay home and others change their minds.",
    ),
  ranked: () =>
    majorityStage(
      "Alternative vote",
      "Ten districts, votes move until somebody has half",
      "One seat per district, and voters rank the candidates. The last one drops out and those votes move to the next choice, until somebody has more than half.",
      "The single transferable vote uses the same ranked ballots in districts with several seats.",
    ),
  list: listStage,
  "mixed-compensatory": () => mixedStage(true),
  "mixed-parallel": () => mixedStage(false),
  block: () => {
    const tallies = joinDistricts(5);
    return {
      name: "Block vote",
      rule: "Each district has several seats and each voter has as many votes as there are seats. If voters stay with one party, the largest party takes every seat.",
      heading: "Two districts, five seats each",
      note: `${LOST} Real voters can spread their votes over several parties, which breaks up clean sweeps.`,
      drawing: <Districts counts={pluralityCounts(tallies)} seats={5} />,
      rows: districtRows(tallies, (winner) => `${named(winner)}, 5 seats`),
    };
  },
};
