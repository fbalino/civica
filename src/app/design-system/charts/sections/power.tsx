import {
  ElectionRounds,
  ElectoralSystemDiagram,
  GovernmentMap,
  SeatBar,
  SeatChart,
  type Chamber,
  type ChamberParty,
  type ElectoralRule,
  type GovernmentBody,
  type GovernmentPower,
} from "@/components/charts/power";
import { CHART_PARTY } from "@/lib/charts";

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

/** One colour per party in every Uruguayan figure of this page. */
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

function Seats() {
  return (
    <>
      <div className="chart-gallery__wide">
        <SeatChart
          title="Uruguay’s Broad Front holds the Senate and falls two seats short in the House"
          description="Each block is one seat, the same size in both chambers. Parties run from the largest at the left, which says nothing about their politics."
          source={uruguaySource}
          notes={<p>The source counts parties for 30 of the 31 Senate seats. The last one is left open.</p>}
          chambers={[house, senate]}
        />
      </div>
      <SeatChart
        title="No party comes near half of Germany’s Bundestag"
        description="630 seats after the election of February 2025. A majority takes 316."
        source={germanySource}
        chambers={[bundestag]}
      />
      <SeatChart
        form="grid"
        title="The same Senate as a block of seats"
        description="For small chambers and tight places. Seats fill each column from the top, and the line follows the last seat a majority needs."
        source={uruguaySource}
        chambers={[senate]}
      />
      <SeatBar
        title="Three parties hold 94 of the 99 House seats"
        description="A chamber as one bar, for lists of elections. The full width is every seat."
        source={uruguaySource}
        chamber={house}
      />
      <SeatChart
        title="Example: party rows that cannot be right"
        description="A chamber whose source lists more party seats than the chamber has. The seats stay, the parties go, and the figure says why."
        source="An invented chamber, to show the state."
        chambers={[{ id: "overfull", name: "Upper house", total: 60, parties: [{ id: "a", name: "Party A", seats: 1446 }, { id: "b", name: "Party B", seats: 1210 }] }]}
      />
      <SeatChart
        form="grid"
        title="Example: parties that may not be shown"
        description="The size of a chamber can be public while its parties are not. The seats stay open and the reason stands below."
        source="An invented chamber, to show the state."
        chambers={[{ id: "withheld", name: "Assembly", total: 45, parties: [], withheld: "The publisher’s terms do not allow Civica to republish the parties." }]}
      />
    </>
  );
}

const orsi = { id: "orsi", name: "Yamandú Orsi", short: "Orsi", color: faColor };
const delgado = { id: "delgado", name: "Álvaro Delgado", short: "Delgado", color: pnColor };
const martinez = { id: "martinez", name: "Daniel Martínez", short: "Martínez", color: faColor };
const lacalle = { id: "lacalle", name: "Luis Lacalle Pou", short: "Lacalle Pou", color: pnColor };

function Rounds() {
  return (
    <>
      <ElectionRounds
        title="2024: both finalists grew, and Orsi passed half"
        description="Uruguay’s presidential election. Share of the votes in each round. The finalists grow towards each other from opposite ends."
        source={uruguaySource}
        elected="orsi"
        first={{
          name: "First round",
          date: "27 October 2024",
          shares: [
            { ...orsi, share: 46.2 },
            { ...delgado, share: 28.2 },
            { id: "ojeda", name: "Andrés Ojeda", short: "Ojeda", color: pcColor, share: 16.9 },
            { id: "others", name: "Others", share: 8.7, remainder: true },
          ],
        }}
        runoff={{ name: "Runoff", date: "24 November 2024", shares: [{ ...orsi, share: 52.1 }, { ...delgado, share: 47.9 }] }}
      />
      <ElectionRounds
        title="2019: the first-round leader lost by 1.2 points"
        description="Uruguay’s presidential election. Share of the votes in each round. The finalists grow towards each other from opposite ends."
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
    </>
  );
}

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

function Governments() {
  return (
    <>
      <div className="chart-gallery__wide">
        <GovernmentMap
          title="In Uruguay two elected powers share every other appointment"
          description="Each line starts at whoever acts, and the verb stands where it arrives."
          source={uruguaySource}
          bodies={uruguayBodies}
          powers={uruguayPowers}
        />
      </div>
      <div className="chart-gallery__wide">
        <GovernmentMap
          title="Germany’s Bundestag has a hand in choosing the president, the chancellor and the court"
          description="Only powers the source states are drawn. Where it does not say who fills a body, the map says so."
          source={germanySource}
          notes={<p>On the court’s judges, the source calls the Bundestag the House of Representatives and the Bundesrat the Senate.</p>}
          bodies={germanyBodies}
          powers={germanyPowers}
        />
      </div>
    </>
  );
}

const RULES: ElectoralRule[] = ["plurality", "two-round", "ranked", "list", "mixed-compensatory", "mixed-parallel", "block"];

export function PowerSection() {
  return (
    <>
      <Seats />
      <Rounds />
      <Governments />
      {RULES.map((rule) => <ElectoralSystemDiagram key={rule} rule={rule} />)}
    </>
  );
}
