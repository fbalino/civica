import Link from "next/link";
import type { ReactNode } from "react";

import { SeatChart } from "./figures";
import { readChamber, type Chamber } from "@/components/charts/power/chamber";
import { CountrySection } from "@/components/country/CountrySection";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { joinWords } from "@/lib/charts";
import { chamberAnswer, leads, type ChamberAnswer } from "@/lib/country/chamber-answer";
import type { SizeGap } from "@/lib/country/chambers";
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

const seatsOf = (count: number) => `${count.toLocaleString("en-US")} seats`;

/** What each source counts, in a sentence for each chamber they differ on. */
export const gapInWords = ({ recorded, factbook }: SizeGap, publisher: string): string =>
  !recorded ? `The Factbook also names the ${factbook!.name.replace(/^the /i, "")}, with ${seatsOf(factbook!.seats)}.`
  : !factbook ? `The Factbook names no ${recorded.name.replace(/^the /i, "")}; ${publisher} gives it ${seatsOf(recorded.seats)}.`
  : recorded.name.toLowerCase() === factbook.name.toLowerCase() ? `${recorded.name}: ${seatsOf(recorded.seats)} in ${publisher}, ${factbook.seats.toLocaleString("en-US")} in the Factbook.`
  : `${recorded.name}, ${seatsOf(recorded.seats)}, in ${publisher}; ${factbook.name}, ${seatsOf(factbook.seats)}, in the Factbook.`;

export function legislatureSection({ name, slug, chambers, seatSources, unsigned, sizes, sizesBy, partyList, factbook, facts }: {
  name: string;
  slug: string;
  chambers: readonly Chamber[];
  seatSources: readonly ("ipu" | "wikidata")[];
  /** Ids of the chambers with party seats of no recorded publisher. */
  unsigned: readonly string[];
  /** Where the two sources count the chambers differently. */
  sizes: readonly SizeGap[];
  /** Whose count is beside the Factbook's: "IPU Parline", or "Civica’s record". */
  sizesBy: (chamberId: string | undefined) => string;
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
  const listed = partyList ? <p><a href={partyList}>The Factbook’s own list of seats by party</a> is in the Almanac.</p> : null;
  const differ = sizes.length > 0 ? <p>The sources do not count the same seats. {sizes.map((gap) => gapInWords(gap, sizesBy(gap.recorded?.id))).join(" ")}</p> : null;
  if (chambers.length === 0 && factbook.length === 0) return <CountrySection id="legislature" title="Legislature" absent={<>No source on record names a legislature for {name}.</>} />;
  const more = <Link href={`/country/${slug}/civica-data#legislature`}>Parties and bills</Link>;
  const drawn = chambers.filter((chamber) => readChamber(chamber).problem === null && chamber.parties.some(({ remainder }) => !remainder));
  if (drawn.length === 0) {
    // An arc of empty seats says no more than its number.
    const reasonOf = (chamber: Chamber) => readChamber(chamber).problem ?? "The record names no party among its members.";
    const alike = new Set(chambers.map(reasonOf)).size === 1;
    const reasons = alike ? chambers.slice(0, 1).map(reasonOf) : chambers.map((chamber) => `${chamber.name}: ${reasonOf(chamber).replace(/^The /, "the ")}`);
    const rows = factbook.length > 0 ? factbook.map((chamber) => ({ term: chamber.name, value: chamberInWords(chamber), note: [chamber.term ? `Term: ${chamber.term}` : null, chamber.women ? `Women: ${chamber.women}` : null].filter(Boolean).join(". ") || undefined })) : chambers.map((chamber) => ({ term: chamber.name, value: seatsOf(chamber.total) }));
    return (
      <CountrySection id="legislature" title="Legislature" more={chambers.length > 0 ? more : undefined} dek={<>{chambers.length === 0 ? <p>{partyList ? "The Factbook gives these figures." : `Civica holds no seats by party for ${name}. These are the Factbook’s figures.`}</p> : reasons.map((reason) => <p key={reason}>{reason}</p>)}{listed}{differ}</>}>
        <DefinitionRows rows={rows} />
        <SourceLine notes={cite(...(factbook.length > 0 ? (["cia"] as const) : []), ...seatSources)} />
      </CountrySection>
    );
  }
  const [lower, upper] = chambers;
  const shown = chambers.filter((chamber) => !unsigned.includes(chamber.id) && readChamber(chamber).problem === null);
  const answer = chamberAnswer(shown);
  const nameOf = (id: string) => (chambers.find((chamber) => chamber.id === id)?.name ?? "").replace(/^the /i, "");
  const title = answer ? titleOf(answer, shown.length < chambers.length ? shown[0].name : null) : `Seats in the ${joinWords(chambers.map(({ id }) => nameOf(id)))}`;
  return (
    <CountrySection id="legislature" title="Legislature" more={more}>
      <SeatChart
        beside
        title={title}
        description={about}
        chambers={upper ? [lower, upper] : [lower]}
        source={<SourceLine notes={cite(...seatSources, ...(facts?.turnoutPercent != null ? (["idea"] as const) : []), "cia", "majority")} />}
        notes={
          unsigned.length > 0 || differ || (listed && shown.length < chambers.length) ? (
            <>
              {unsigned.length > 0 ? <p>The record names no publisher for the seats by party{chambers.length > 1 ? ` in the ${joinWords(unsigned.map(nameOf))}` : ""}, so no finding rests on them.</p> : null}
              {differ}
              {shown.length < chambers.length ? listed : null}
            </>
          ) : undefined
        }
      />
    </CountrySection>
  );
}
