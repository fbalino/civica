import { daysAsHere } from "./dates";
import { fieldOf } from "./factbook-government";

/** "President Jose Pedro CASTILLO" as the page writes names. A word of three capitals or fewer may be an acronym, and stays. */
const namesAsHere = (text: string) =>
  text.replace(/(\p{Lu}\p{Ll}[\p{L}.’'-]* )(\p{Lu}{4,}(?:[-’']\p{Lu}+)*)(?=$|[\s,.;:)’'])/gu, (_, before: string, word: string) => before + word.toLowerCase().replace(/(^|[-’'])(\p{L})/gu, (__, mark: string, letter: string) => mark + letter.toUpperCase()));

/** Where authority rests, when it is not where the posts are. */
const AUTHORITY = /\bultimate authority\b|\bmost powerful positions?\b|\bcontrolled entirely by\b|\bde facto head\b/i;
/** The map already says so. */
const BOTH = /^the president is (?:both )?(?:the )?(?:chief|head) of state\b[^.;]*$/i;
const LONGEST = 320;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sentence = (text: string) => `${capital(namesAsHere(daysAsHere(text.replace(/\bXI Jinping\b/g, "Xi Jinping").replace(/[.;\s]+$/, ""))))}.`;

/**
 * The Factbook's own remarks on the executive, one by one and without their
 * numbers: what it says of where authority rests, and the rest. A long one is
 * left to the Almanac, which has them all.
 */
export function remarksOn(government: unknown): { authority: string | null; others: string[] } {
  const note = fieldOf(government, "Executive branch", "note")?? "";
  const remarks = note
    .split(/\n+|(?:^|\s)notes?\s*\d*\s*(?::|[-–] )\s*/i)
    .map((each) => each.trim())
    .filter((each) => each && !BOTH.test(each.replace(/[.\s]+$/, "")));
  const authority = remarks.find((each) => AUTHORITY.test(each));
  // Of a remark with several clauses, the ones about authority.
  const clauses = authority?.split(/;\s*/).filter((clause) => AUTHORITY.test(clause)) ?? [];
  return { authority: clauses.length > 0 ? sentence(clauses.join("; ")) : null, others: remarks.filter((each) => each !== authority && each.length <= LONGEST).map(sentence) };
}
