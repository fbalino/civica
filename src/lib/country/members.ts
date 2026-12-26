import { joinWords } from "@/lib/charts/words";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { writtenDate } from "./dates";
import { entryOvertaken, type ElectionLine } from "./elections";
import type { FactbookChamber } from "./factbook-government";

const EDITION = writtenDate(CIA_FACTBOOK_RETRIEVED_AT.slice(0, 7));
const named = ({ name }: FactbookChamber) => `the ${name.replace(/^the /i, "")}`;

/** Said of a chamber the source prints a share for although it had no members: "0%" is then the share of nobody. */
const emptyInWords = (chambers: readonly FactbookChamber[]) =>
  [...Map.groupBy(chambers, ({ unseated }) => unseated)].map(([unseated, some]) => `When the Factbook’s entry was archived in ${EDITION}, ${joinWords(some.map(named))} ${some.length > 1 ? unseated!.replace(/^was/, "were") : unseated}, so no share of women is given for ${some.length > 1 ? "them" : "it"}.`);

/**
 * The share of women in each chamber, whose it is, and how old. The entry is
 * dated by its edition, never by a vote it knows of: a second chamber renewed
 * two years before says nothing of when the members were counted.
 */
export function womenInWords(chambers: readonly FactbookChamber[], held: readonly ElectionLine[]): string | null {
  const counted = chambers.filter(({ women }) => women !== null);
  const overtaken = entryOvertaken(chambers, held);
  const [empty, seated] = [counted.filter(({ unseated }) => unseated), counted.filter(({ unseated }) => !unseated)];
  const sharesOf = (some: readonly FactbookChamber[]) => joinWords(some.map((chamber) => `${chamber.women} of seats${counted.length > 1 ? ` in ${named(chamber)}` : ""}`));
  const [now, before] = [seated.filter(({ slot }) => !overtaken.has(slot)), seated.filter(({ slot }) => overtaken.has(slot))];
  const said = [
    ...(now.length > 0 ? [`Women hold ${sharesOf(now)}.`] : []),
    ...(before.length > 0 ? [`In the Factbook’s entry, archived in ${EDITION} and older than the latest vote, women held ${sharesOf(before)}.`] : []),
    ...emptyInWords(empty),
  ];
  return said.length > 0 ? said.join(" ") : null;
}

/** The same for one chamber in a list, where its name stands before it: "Women: 30%". */
export function womenBeside(chamber: FactbookChamber, chambers: readonly FactbookChamber[], held: readonly ElectionLine[]): string | null {
  if (chamber.women === null) return null;
  if (chamber.unseated) return `Women: no share, because the chamber ${chamber.unseated} by ${EDITION}`;
  return `Women${entryOvertaken(chambers, held).has(chamber.slot) ? `, in an entry of ${EDITION} older than the latest vote` : ""}: ${chamber.women}`;
}
