import Link from "next/link";

import { IntentLink } from "@/components/IntentLink";
import type { ReactNode } from "react";

import { SeatChart } from "./figures";
import { readChamber, type Chamber } from "@/components/charts/power/chamber";
import { CountrySection } from "@/components/country/CountrySection";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { joinWords } from "@/lib/charts";
import { leads, whoControls, type ChamberAnswer } from "@/lib/country/chamber-answer";
import { forEitherChamber, type SizeGap } from "@/lib/country/chambers";
import { entryOvertaken, type ElectionLine } from "@/lib/country/elections";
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
function titleOf({ headline, detail, seats, split, past }: ChamberAnswer): string {
  if (past) return headline;
  if (split && seats.length > 0 && seats.every(({ open }) => !open)) return joinWords(seats.map(({ party, name }) => `${party} ${leads(party)} the ${name.replace(/^the /i, "")}`));
  if (split || seats.length === 0) return headline;
  const rest = detail.slice(0, -1);
  if (/ a majority\b/.test(headline)) return `${headline}${rest.slice("A majority".length)}`;
  return `${headline}: ${rest.charAt(0).toLowerCase()}${rest.slice(1)}`;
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

export function legislatureSection({ name, slug, hasBills, chambers, governing, seatSources, seatPages, sizes, sizesBy, partyList, factbook, held, facts }: {
  name: string;
  slug: string;
  /** Civica follows the bills of this parliament. */
  hasBills: boolean;
  chambers: readonly Chamber[];
  /** Parties the record of the seats has as in government. */
  governing: readonly string[];
  seatSources: readonly ("ipu" | "wikidata")[];
  /** Where each chamber's seats can be checked, by the chamber's name. */
  seatPages: readonly (readonly [chamber: string, url: string])[];
  /** Where the two sources count the chambers differently. */
  sizes: readonly SizeGap[];
  /** Whose count is beside the Factbook's: "IPU Parline", or "Civica’s record". */
  sizesBy: (chamberId: string | undefined) => string;
  partyList: string | null;
  factbook: readonly FactbookChamber[];
  /** Past votes, to tell whose members the Factbook's figures count. */
  held: readonly ElectionLine[];
  facts: LegislatureKeyFacts | null;
}, cite: Cite): ReactNode {
  const terms = [...new Set(factbook.flatMap(({ name: chamber, term }) => (term ? [factbook.length > 1 ? `${term} in the ${chamber.replace(/^the /i, "")}` : term] : [])))];
  const sameTerm = new Set(factbook.map(({ term }) => term)).size === 1 && factbook[0]?.term;
  const women = factbook.filter((chamber) => chamber.women);
  const overtaken = entryOvertaken(factbook, held);
  const sharesOf = (some: readonly FactbookChamber[]) => joinWords(some.map(({ name: chamber, women: share }) => `${share} of seats${women.length > 1 ? ` in the ${chamber.replace(/^the /i, "")}` : ""}`));
  const [now, before] = [women.filter(({ slot }) => !overtaken.has(slot)), women.filter(({ slot }) => overtaken.has(slot))];
  const about = (
    <>
      {facts && (facts.electoralSystem || facts.turnoutPercent != null || facts.lastElectionResultsStatus) ? (
        <p>
          {facts.electoralSystem ? `${facts.electionChamber ? `The ${facts.electionChamber.replace(/^the /i, "")} is elected by` : "Elected by"} ${SYSTEMS[facts.electoralSystem] ?? facts.electoralSystem.toLowerCase()}. ` : null}
          {facts.turnoutPercent != null ? <>{facts.turnoutPercent.toFixed(1)}% of voters turned out in {facts.lastElectionYear}.<SourceMark notes={cite("idea")} /></> : null}
          {facts.lastElectionResultsStatus === "compiled" ? <> <Link href="/elections">The result by party</Link> is under Elections.</> : facts.lastElectionResultsStatus === "not_compiled" ? " The result of that vote by party is not compiled under Elections." : null}
        </p>
      ) : null}
      {governing.length > 0 ? <p>Recorded as in government: {joinWords(governing)}.<SourceMark notes={cite(...seatSources)} /></p> : null}
      {women.length > 0 || terms.length > 0 ? (
        <p>
          {terms.length > 0 ? `Members serve ${sameTerm ? sameTerm : joinWords(terms)}. ` : null}
          {[...(now.length > 0 ? [`Women hold ${sharesOf(now)}.`] : []), ...(before.length > 0 ? [`In the Factbook’s entry, which ends in ${overtaken.get(before[0].slot)}, women held ${sharesOf(before)}.`] : [])].join(" ")}
          <SourceMark notes={cite("cia")} />
        </p>
      ) : null}
    </>
  );
  const listed = partyList ? <p><a href={partyList}>The Factbook’s own list of seats by party</a> is in the Almanac.</p> : null;
  const differ = sizes.length > 0 ? <p>The sources do not count the same seats. {sizes.map((gap) => gapInWords(gap, sizesBy(gap.recorded?.id))).join(" ")}</p> : null;
  if (chambers.length === 0 && factbook.length === 0) return <CountrySection id="legislature" title="Legislature" absent={<>No source on record names a legislature for {name}.</>} />;
  const more = hasBills ? <IntentLink href={`/country/${slug}/civica-data#bills`}>Its latest bills</IntentLink> : undefined;
  const drawn = chambers.filter((chamber) => readChamber(chamber).problem === null && chamber.parties.some(({ remainder }) => !remainder));
  if (drawn.length === 0) {
    // An arc of empty seats says no more than its number.
    const reasonOf = (chamber: Chamber) => readChamber(chamber).problem ?? "The record names no party among its members.";
    const alike = new Set(chambers.map(reasonOf)).size === 1;
    const reasons = alike ? chambers.slice(0, 1).map(reasonOf).map(chambers.length > 1 ? forEitherChamber : String) : chambers.map((chamber) => `${chamber.name}: ${reasonOf(chamber).replace(/^The /, "the ")}`);
    const rows = factbook.length > 0 ? factbook.map((chamber) => ({ term: chamber.name, value: chamberInWords(chamber), note: [chamber.term ? `Term: ${chamber.term}` : null, chamber.women ? `Women${overtaken.has(chamber.slot) ? `, in an entry that ends in ${overtaken.get(chamber.slot)}` : ""}: ${chamber.women}` : null].filter(Boolean).join(". ") || undefined })) : chambers.map((chamber) => ({ term: chamber.name, value: seatsOf(chamber.total) }));
    return (
      <CountrySection id="legislature" title="Legislature" more={chambers.length > 0 ? more : undefined} dek={<>{chambers.length === 0 ? <p>{partyList ? "The Factbook gives these figures." : `Civica holds no seats by party for ${name}. These are the Factbook’s figures.`}</p> : reasons.map((reason) => <p key={reason}>{reason}</p>)}{listed}{differ}</>}>
        <DefinitionRows rows={rows} />
        <SourceLine notes={cite(...(factbook.length > 0 ? (["cia"] as const) : []), ...seatSources)} />
      </CountrySection>
    );
  }
  const [lower, upper] = chambers;
  const { answer, shown, remarks, won } = whoControls(chambers);
  const title = answer ? titleOf(answer) : `Seats in the ${joinWords(chambers.map(({ name: own }) => own.replace(/^the /i, "")))}`;
  // The chart gives the reason under a chamber it draws without parties. What was won in a vote, and what is vacant, stands here.
  const told = [answer?.past ? answer.detail : null, remarks, ...won].filter((line) => line !== null);
  return (
    <CountrySection id="legislature" title="Legislature" more={more}>
      <SeatChart
        beside
        title={title}
        description={about}
        chambers={upper ? [lower, upper] : [lower]}
        source={<SourceLine notes={cite(...seatSources, ...(facts?.turnoutPercent != null ? (["idea"] as const) : []), "cia", "majority")} />}
        notes={
            <>
              {told.map((line) => <p key={line}>{line}</p>)}
              {differ}
              {shown.length < chambers.length || answer?.past ? listed : null}
              {seatPages.length > 0 ? <p>The publisher’s own record: {seatPages.map(([chamber, url], i) => <span key={chamber}>{i > 0 ? ", " : null}<a href={url} rel="external noreferrer">{chamber}</a></span>)}.</p> : null}
              <p>These seats are not offered as a file until their publisher’s <a href="/licensing#rights-manifest">terms</a> are settled.</p>
            </>
        }
      />
    </CountrySection>
  );
}
