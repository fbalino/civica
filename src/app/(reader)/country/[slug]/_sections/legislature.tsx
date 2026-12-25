import Link from "next/link";
import type { ReactNode } from "react";

import { SeatChart } from "./figures";
import type { Chamber } from "@/components/charts/power/chamber";
import { CountrySection } from "@/components/country/CountrySection";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { joinWords } from "@/lib/charts";
import { chamberAnswer, leads, type ChamberAnswer } from "@/lib/country/chamber-answer";
import type { FactbookChamber } from "@/lib/country/factbook-government";
import type { LegislatureKeyFacts } from "@/lib/db/queries-legislature";
import type { Cite } from "./notes";

/** The short names of voting systems, as they read in a sentence. */
const SYSTEMS: Readonly<Record<string, string>> = {
  "List PR": "party-list proportional representation",
  "First Past the Post": "first past the post",
  "Mixed-Member Proportional": "mixed-member proportional representation",
  "Parallel (MMM)": "parallel voting",
  "Two-Round": "voting in two rounds",
  "FPTP + Block Vote": "first past the post and block vote",
};

const FILLED = { directly: "all directly elected", indirectly: "all indirectly elected", "by appointment": "all appointed" } as const;

/** The answer of the page's opening in one line, without saying "a majority" twice. */
function titleOf({ headline, detail, seats, split }: ChamberAnswer, only: string | null): string {
  const where = only ? `${headline} in the ${only}` : headline;
  if (split && seats.length > 0) return joinWords(seats.map(({ party, name }) => `${party} ${leads(party)} the ${name.replace(/^the /i, "")}`));
  if (seats.length === 0) return where;
  const rest = detail.slice(0, -1);
  if (/ a majority$/.test(headline)) return `${where}${rest.slice("A majority".length)}`;
  return `${where}: ${rest.charAt(0).toLowerCase()}${rest.slice(1)}`;
}

/** One chamber in the Factbook's figures: "31 seats, all directly elected". */
export const chamberInWords = ({ seats, filled, mix }: FactbookChamber) => `${seats.toLocaleString("en-US")} seats${filled ? `, ${FILLED[filled]}` : mix ? `, ${mix}` : ""}`;

export function legislatureSection({ name, slug, chambers, seatSources, unnamed, partyList, factbook, facts }: {
  name: string;
  slug: string;
  chambers: readonly Chamber[];
  seatSources: readonly ("ipu" | "wikidata")[];
  /** Chambers with party seats of no recorded publisher. */
  unnamed: readonly string[];
  partyList: string | null;
  factbook: readonly FactbookChamber[];
  facts: LegislatureKeyFacts | null;
}, cite: Cite): ReactNode {
  const terms = [...new Set(factbook.flatMap(({ name: chamber, term }) => (term ? [factbook.length > 1 ? `${term} in the ${chamber.replace(/^the /i, "")}` : term] : [])))];
  const sameTerm = new Set(factbook.map(({ term }) => term)).size === 1 && factbook[0]?.term;
  const women = factbook.filter((chamber) => chamber.women);
  const about = (
    <>
      {facts?.electoralSystem || facts?.turnoutPercent != null ? (
        <p>
          {facts.electoralSystem ? `${facts.electionChamber ? `The ${facts.electionChamber.replace(/^the /i, "")} is elected by` : "Elected by"} ${SYSTEMS[facts.electoralSystem] ?? facts.electoralSystem.toLowerCase()}. ` : null}
          {facts.turnoutPercent != null ? <>{facts.turnoutPercent.toFixed(1)}% of voters turned out in {facts.lastElectionYear}.<SourceMark notes={cite("idea")} /></> : null}
        </p>
      ) : null}
      {women.length > 0 || terms.length > 0 ? (
        <p>
          {terms.length > 0 ? `Members serve ${sameTerm ? sameTerm : joinWords(terms)}. ` : null}
          {women.length > 0 ? `Women hold ${joinWords(women.map(({ name: chamber, women: share }) => `${share} of seats${women.length > 1 ? ` in the ${chamber.replace(/^the /i, "")}` : ""}`))}.` : null}
          <SourceMark notes={cite("cia")} />
        </p>
      ) : null}
    </>
  );
  const listed = partyList ? <p><a href={partyList}>The Factbook’s own list of seats</a> is in the Almanac.</p> : undefined;
  if (chambers.length === 0) {
    if (factbook.length === 0) return <CountrySection id="legislature" title="Legislature" absent={<>No source on record names a legislature for {name}.</>} />;
    return (
      <CountrySection id="legislature" title="Legislature" dek={<p>Civica holds no seats by party for {name}. These are the Factbook’s figures.</p>}>
            <DefinitionRows rows={factbook.map((chamber) => ({ term: chamber.name, value: chamberInWords(chamber), note: [chamber.term ? `Term: ${chamber.term}` : null, chamber.women ? `Women: ${chamber.women}` : null].filter(Boolean).join(". ") || undefined }))} />
            <SourceLine notes={cite("cia")} />
      </CountrySection>
    );
  }
  const [lower, upper] = chambers;
  const shown = chambers.filter(({ withheld, parties }) => !withheld && parties.length > 0);
  const answer = chamberAnswer(shown);
  const title = answer ? titleOf(answer, shown.length < chambers.length ? shown[0].name : null) : `Seats in the ${joinWords(chambers.map((chamber) => chamber.name.replace(/^the /i, "")))}`;
  return (
    <CountrySection id="legislature" title="Legislature" more={<Link href={`/country/${slug}/civica-data#legislature`}>Parties and bills</Link>}>
      <SeatChart
        beside
        title={title}
        description={about}
        chambers={upper ? [lower, upper] : [lower]}
        source={<SourceLine notes={cite(...seatSources, ...(facts?.turnoutPercent != null ? (["idea"] as const) : []), "cia", "majority")} />}
        notes={
          unnamed.length > 0 || (listed && shown.length < chambers.length) ? (
            <>
              {unnamed.length > 0 ? <p>The record does not name the publisher of the party seats{chambers.length > 1 ? ` in the ${joinWords(unnamed.map((chamber) => chamber.replace(/^the /i, "")))}` : ""}.</p> : null}
              {shown.length < chambers.length ? listed : null}
            </>
          ) : undefined
        }
      />
    </CountrySection>
  );
}
