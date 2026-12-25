import { joinWords } from "@/lib/charts/words";
import { formatPopulation } from "@/lib/i18n/presentation";

const article = (word: string) => (/^(?:[aeio]|un(?!i| ))/i.test(word) ? "An" : "A");

/**
 * The place in a sentence, from its form of government, its population and its
 * capital. It never opens with the name, which the page has just said and
 * which English gives an article for some places and not for others.
 */
export function placeInWords({ form, people, continent, capital, status }: { form: string | null; people: string | null; continent: string | null; capital: string | null; status: string }): string {
  const plain = form?.replace(/\s*\([^)]*\)/g, "") ?? "";
  // Only a form that is a noun fits the sentence. Of "in transition" or "theocratic" the masthead has the words.
  const noun = /^[\w' -]*\b(?:republic|monarchy|sultanate|democracy|state|federation|regime)$/i.test(plain) && plain.length <= 60 && !plain.includes(" - ") ? plain : status;
  const kind = noun.charAt(0).toLowerCase() + noun.slice(1);
  const first = `${/^the /i.test(kind) ? "" : `${article(kind)} `}${kind.replace(/^un /i, "UN ")}${people ? ` of ${people} people` : ""}${continent ? ` in ${continent}` : ""}.`;
  return `${first.charAt(0).toUpperCase()}${first.slice(1)}${capitalsInWords(capital)}`;
}

/**
 * "La Paz (administrative capital); Sucre (constitutional capital)" as a
 * sentence. Remarks stay in the Almanac, where the whole line is.
 */
function capitalsInWords(printed: string | null): string {
  if (!printed || /^no official/i.test(printed)) return "";
  const bare = printed.replace(/;\s*note\b.*$/i, "").replace(/\s*\([^)]*\)/g, "").replace(/ in Romanian$/, "");
  const parts = (/capital/i.test(printed) ? bare.split(/[;,]\s*/) : bare.split(/;\s*/)).map((part) => part.trim()).filter((part) => /^\p{Lu}/u.test(part) && !/ is /.test(part));
  if (parts.length === 0) return "";
  const names = joinWords(parts).replace(/\.$/, "");
  return parts.length === 1 ? ` The capital is ${names}.` : ` The capitals are ${names}.`;
}

/** "3.4 million", for a sentence. */
export function peopleInWords(count: number | null): string | null {
  if (!count || count < 1) return null;
  const compact = formatPopulation(count);
  return compact.replace(/B$/, " billion").replace(/M$/, " million").replace(/^(\d+)K$/, "$1,000");
}
