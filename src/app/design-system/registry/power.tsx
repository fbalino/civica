import {
  ElectionRounds,
  ElectoralSystemComparison,
  ElectoralSystemDiagram,
  GovernmentMap,
  SeatBar,
  SeatBarCell,
  SeatChart,
  type Chamber,
  type ChamberParty,
  type ElectoralRule,
  type GovernmentBody,
  type GovernmentPower,
} from "@/components/charts/power";
import { CHART_PARTY } from "@/lib/charts";

import type { RegistryGroup } from "./types";

/*
 * Seats, votes and rules as stated in the January 2026 archive of the CIA
 * World Factbook, which is in the public domain. Nothing here is read from the
 * database, so the figures never change with the site.
 */
const Factbook = ({ country, href }: { country: string; href: string }) => (
  <>
    Source: <a href={href}>CIA World Factbook, {country}</a>, January 2026 archive. Public domain.
  </>
);
const uruguaySource = <Factbook country="Uruguay" href="https://www.cia.gov/the-world-factbook/countries/uruguay/" />;
const germanySource = <Factbook country="Germany" href="https://www.cia.gov/the-world-factbook/countries/germany/" />;

/** One color per party in every Uruguayan figure of this page. */
const [faColor, pnColor, pcColor, caColor] = CHART_PARTY;

const FA = { id: "fa", name: "Broad Front", short: "FA", color: faColor };
const PN = { id: "pn", name: "National Party", short: "PN", color: pnColor };
const PC = { id: "pc", name: "Colorado Party", short: "PC", color: pcColor };
const other = (seats: number): ChamberParty => ({ id: "other", name: "Other parties", short: "Other", seats, remainder: true });

const house: Chamber = {
  id: "house",
  name: "House of Representatives",
  total: 99,
  parties: [{ ...FA, seats: 48 }, { ...PN, seats: 29 }, { ...PC, seats: 17 }, other(5)],
};
const senate: Chamber = {
  id: "senate",
  name: "Senate",
  total: 31,
  parties: [{ ...FA, seats: 16 }, { ...PN, seats: 9 }, { ...PC, seats: 5 }],
};
const bundestag: Chamber = {
  id: "bundestag",
  name: "Bundestag",
  total: 630,
  parties: [
    { id: "cdu", name: "Christian Democratic Union", short: "CDU", seats: 164 },
    { id: "afd", name: "Alternative for Germany", short: "AfD", seats: 152 },
    { id: "spd", name: "Social Democratic Party", short: "SPD", seats: 120 },
    { id: "gruene", name: "Green Party", short: "Green", seats: 85 },
    { id: "linke", name: "Left Party", short: "Left", seats: 64 },
    { id: "csu", name: "Christian Social Union", short: "CSU", seats: 44 },
    other(1),
  ],
};

const orsi = { id: "orsi", name: "Yamandú Orsi", short: "Orsi", color: faColor };
const delgado = { id: "delgado", name: "Álvaro Delgado", short: "Delgado", color: pnColor };
const martinez = { id: "martinez", name: "Daniel Martínez", short: "Martínez", color: faColor };
const lacalle = { id: "lacalle", name: "Luis Lacalle Pou", short: "Lacalle Pou", color: pnColor };

const uruguayBodies: GovernmentBody[] = [
  { id: "electorate", kind: "electorate", name: "The electorate" },
  { id: "president", kind: "executive", name: "President", facts: ["Yamandú Orsi, since March 2025", "Head of state and of government", "Five years, no consecutive terms"] },
  { id: "assembly", kind: "legislature", name: "General Assembly", facts: ["Five-year terms, renewed in full"], chambers: [{ name: "Senate", seats: 31 }, { name: "House of Representatives", seats: 99 }] },
  { id: "council", kind: "executive", name: "Council of Ministers" },
  { id: "court", kind: "judiciary", name: "Supreme Court of Justice", facts: ["Five judges, ten-year terms"] },
];
const uruguayPowers: GovernmentPower[] = [
  { by: "electorate", verb: "elects", body: "president", how: "by absolute majority, in two rounds if needed" },
  { by: "electorate", verb: "elects", body: "assembly", how: "by proportional representation" },
  { by: "president", verb: "appoints", body: "council" },
  { by: "assembly", verb: "approves", body: "council" },
  { by: "president", verb: "nominates", body: "court" },
  { by: "assembly", verb: "appoints", body: "court", how: "by a two-thirds vote in joint session" },
];

const germanyBodies: GovernmentBody[] = [
  { id: "electorate", kind: "electorate", name: "The electorate" },
  { id: "bundestag", kind: "legislature", name: "Bundestag", facts: ["630 seats, four-year terms"] },
  { id: "bundesrat", kind: "legislature", name: "Bundesrat", facts: ["69 seats"], origin: "All members are appointed" },
  { id: "states", kind: "other", name: "State parliaments", plural: true },
  { id: "president", kind: "head_of_state", name: "President", facts: ["Frank-Walter Steinmeier, since March 2017"] },
  { id: "chancellor", kind: "executive", name: "Chancellor", facts: ["Friedrich Merz, since May 2025"] },
  { id: "cabinet", kind: "executive", name: "Cabinet" },
  { id: "court", kind: "judiciary", name: "Federal Constitutional Court", facts: ["Twelve-year terms"] },
];
const germanyPowers: GovernmentPower[] = [
  { by: "electorate", verb: "elects", body: "bundestag", how: "under a mixed system" },
  { by: "bundestag", verb: "elects", body: "president", how: "as half of the Federal Convention" },
  { by: "states", verb: "elects", body: "president", how: "through delegates, who are half of the Federal Convention" },
  { by: "bundestag", verb: "elects", body: "chancellor" },
  { by: "president", verb: "appoints", body: "chancellor" },
  { by: "chancellor", verb: "nominates", body: "cabinet" },
  { by: "president", verb: "appoints", body: "cabinet" },
  { by: "bundestag", verb: "elects", body: "court", how: "half the judges" },
  { by: "bundesrat", verb: "elects", body: "court", how: "half the judges" },
];

const RULES: ElectoralRule[] = ["plurality", "two-round", "ranked", "list", "mixed-compensatory", "mixed-parallel", "block"];

export const power: RegistryGroup = {
  id: "power",
  title: "Who holds power",
  intro: "Seats, votes, appointments, and the rules that turn votes into seats.",
  entries: [
    {
      name: "SeatChart",
      file: "src/components/charts/power/SeatChart.tsx",
      purpose: "Who holds the seats of a chamber, and whether anyone has a majority.",
      rule: "One dot is one seat, and two chambers share one size of dot. The largest party stands at the left, which says nothing about its politics. Seats the source gives to nobody stay open and are counted. Past eight parties the smallest are counted together, by their seats and never by their color. Pass withheld when the parties may not be shown: the seats stay and the reason is printed. Pass won for the result of a vote that says nothing of today. In a list, use SeatBar.",
      examples: [
        {
          state: "Two chambers, with a seat the source leaves open",
          wide: true,
          show: (
            <SeatChart
              title="Uruguay’s Broad Front holds the Senate and falls two seats short in the House"
              description="Each dot is one seat, the same size in both chambers. Parties run from the largest at the left, which says nothing about their politics."
              source={uruguaySource}
              notes={<p>The source counts parties for 30 of the 31 Senate seats. The last one is left open.</p>}
              chambers={[house, senate]}
            />
          ),
        },
        {
          state: "A large chamber",
          show: (
            <SeatChart
              title="No party comes near half of Germany’s Bundestag"
              description="630 seats after the election of February 2025. A majority takes 316."
              source={germanySource}
              chambers={[bundestag]}
            />
          ),
        },
        {
          state: "form=“grid”, for small chambers and tight places",
          show: (
            <SeatChart
              form="grid"
              title="The same Senate as a block of seats"
              description="Seats fill each column from the top, and the line follows the last seat a majority needs."
              source={uruguaySource}
              chambers={[senate]}
            />
          ),
        },
        {
          state: "alongside: two figures in columns, with seats of one size",
          wide: true,
          show: (
            <div className="ds-columns">
              <SeatChart title="Example: the House" description="99 seats." source={uruguaySource} chambers={[house]} alongside={[senate]} />
              <SeatChart title="Example: the Senate" description="31 seats, each as large as one of the House." source={uruguaySource} chambers={[senate]} alongside={[house]} />
            </div>
          ),
        },
        {
          state: "Rows that cannot be right",
          show: (
            <SeatChart
              title="Example: party rows that cannot be right"
              description="A chamber whose source lists more party seats than the chamber has. The seats stay, the parties go, and the figure says why."
              source="An invented chamber, to show the state."
              chambers={[{ id: "overfull", name: "Upper house", total: 60, parties: [{ id: "a", name: "Party A", seats: 1446 }, { id: "b", name: "Party B", seats: 1210 }] }]}
            />
          ),
        },
        {
          state: "noMajority, for a council that is appointed",
          show: (
            <SeatChart
              title="Example: a council nobody can win"
              description="Every member is appointed, so no majority is marked."
              source="An invented council, to show the state."
              chambers={[{ id: "council", name: "Council", total: 60, noMajority: true, parties: [{ id: "appointed", name: "Appointed members", seats: 60, remainder: true }] }]}
            />
          ),
        },
        {
          state: "won: the seats of one vote, where who holds the chamber is not on record",
          show: (
            <SeatChart
              title="Example: Party A won the most seats voted on in July 2025"
              description="Half of a chamber of 90 was voted on. Only those seats are drawn, under the date of the vote, and no majority is marked."
              source="An invented chamber, to show the state."
              chambers={[{ id: "won", name: "Senate", total: 90, won: { votedOn: "2025-07-20", covers: "part", newer: null }, parties: [{ id: "a", name: "Party A", seats: 20 }, { id: "b", name: "Party B", seats: 15 }, { id: "c", name: "Party C", seats: 10 }] }]}
            />
          ),
        },
        {
          state: "vacant: seats that nobody holds",
          show: (
            <SeatChart
              title="Example: Party A leads, eight seats short of a majority"
              description="A vacant seat has no member, so it is no gap in the record. The majority still counts it."
              source="An invented chamber, to show the state."
              chambers={[{ id: "vacant", name: "Assembly", total: 60, vacant: { seats: 10, words: "leaving 10 seats vacant", majority: 31 }, parties: [{ id: "a", name: "Party A", seats: 23 }, { id: "b", name: "Party B", seats: 17 }, { id: "c", name: "Party C", seats: 10 }] }]}
            />
          ),
        },
        {
          state: "Withheld",
          show: (
            <SeatChart
              form="grid"
              title="Example: parties that may not be shown"
              description="The size of a chamber can be public while its parties are not. The seats stay open and the reason stands below."
              source="An invented chamber, to show the state."
              chambers={[{ id: "withheld", name: "Assembly", total: 45, parties: [], withheld: "The publisher’s terms do not allow Civica to republish the parties." }]}
            />
          ),
        },
      ],
    },
    {
      name: "SeatBar",
      covers: ["SeatBarCell"],
      file: "src/components/charts/power/SeatBar.tsx",
      purpose: "A chamber as one bar.",
      rule: "For lists of chambers or elections, where a SeatChart is too tall. The full width is every seat. Pass majority to say who holds the seats when the line stands over another party's block. SeatBarCell is the same bar for one row of a long list: no title, no majority line, every party named beneath.",
      examples: [
        {
          state: "One chamber",
          wide: true,
          show: (
            <SeatBar
              title="Three parties hold 94 of the 99 House seats"
              description="The full width is every seat."
              source={uruguaySource}
              chamber={house}
            />
          ),
        },
        {
          state: "The holder named, where the line stands over another party",
          wide: true,
          show: (
            <SeatBar
              title="Three parties hold 94 of the 99 House seats"
              description="The full width is every seat."
              source={uruguaySource}
              chamber={house}
              majority="Broad Front holds 48, 50 needed"
            />
          ),
        },
        { state: "In a row of a list, SeatBarCell", show: <SeatBarCell chamber={bundestag} /> },
      ],
    },
    {
      name: "ElectionRounds",
      file: "src/components/charts/power/ElectionRounds.tsx",
      purpose: "The shares of the vote in one or two rounds.",
      rule: "Finalists keep their side in both rounds, and grow towards half from opposite ends. Everyone else is grouped and named.",
      examples: [
        {
          state: "The leader of the first round won",
          show: (
            <ElectionRounds
              title="2024: both finalists grew, and Orsi passed half"
              description="Uruguay’s presidential election. Share of the votes in each round. The finalists grow towards each other from opposite ends."
              source={uruguaySource}
              elected="orsi"
              first={{
                name: "First round",
                date: "October 27, 2024",
                shares: [
                  { ...orsi, share: 46.2 },
                  { ...delgado, share: 28.2 },
                  { id: "ojeda", name: "Andrés Ojeda", short: "Ojeda", color: pcColor, share: 16.9 },
                  { id: "others", name: "Others", share: 8.7, remainder: true },
                ],
              }}
              runoff={{ name: "Runoff", date: "November 24, 2024", shares: [{ ...orsi, share: 52.1 }, { ...delgado, share: 47.9 }] }}
            />
          ),
        },
        {
          state: "The leader of the first round lost",
          show: (
            <ElectionRounds
              title="2019: the first-round leader lost by 1.2 points"
              description="Uruguay’s presidential election. Share of the votes in each round."
              source={uruguaySource}
              elected="lacalle"
              first={{
                name: "First round",
                shares: [
                  { ...martinez, share: 40.7 },
                  { ...lacalle, share: 29.7 },
                  { id: "talvi", name: "Ernesto Talvi", short: "Talvi", color: pcColor, share: 12.8 },
                  { id: "manini", name: "Guido Manini Ríos", short: "Manini Ríos", color: caColor, share: 11.3 },
                  { id: "others", name: "Others", share: 5.5, remainder: true },
                ],
              }}
              runoff={{ name: "Runoff", shares: [{ ...lacalle, share: 50.6 }, { ...martinez, share: 49.4 }] }}
            />
          ),
        },
      ],
    },
    {
      name: "GovernmentMap",
      file: "src/components/charts/power/GovernmentMap.tsx",
      purpose: "Who elects, appoints, or approves whom.",
      rule: "Each line starts at whoever acts, and the verb stands where it arrives. Draw only powers the source states. Where it does not say who fills a body, the map says so. Everything drawn is also in the table.",
      examples: [
        {
          state: "Two elected powers",
          wide: true,
          show: (
            <GovernmentMap
              title="In Uruguay two elected powers share every other appointment"
              description="Each line starts at whoever acts, and the verb stands where it arrives."
              source={uruguaySource}
              bodies={uruguayBodies}
              powers={uruguayPowers}
            />
          ),
        },
        {
          state: "Many powers, and a body nobody in the source fills",
          wide: true,
          show: (
            <GovernmentMap
              title="Germany’s Bundestag has a hand in choosing the president, the chancellor and the court"
              description="Only powers the source states are drawn. Where it does not say who fills a body, the map says so."
              source={germanySource}
              notes={<p>On the court’s judges, the source calls the Bundestag the House of Representatives and the Bundesrat the Senate.</p>}
              bodies={germanyBodies}
              powers={germanyPowers}
            />
          ),
        },
      ],
    },
    {
      name: "ElectoralSystemDiagram",
      covers: ["ElectoralSystemComparison"],
      file: "src/components/charts/power/ElectoralSystemDiagram.tsx",
      purpose: "How one electoral rule turns the same votes into seats.",
      rule: "For explaining a rule, never for a real election. Every rule starts from the same invented votes, so readers can compare the results. ElectoralSystemComparison puts all the rules in one figure, to open a page with.",
      examples: [
        { state: "Every rule at once, ElectoralSystemComparison", wide: true, show: <ElectoralSystemComparison /> },
        ...RULES.map((rule) => ({ state: rule, show: <ElectoralSystemDiagram rule={rule} /> })),
      ],
    },
  ],
};
