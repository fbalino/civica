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
  return `${first.charAt(0).toUpperCase()}${first.slice(1)}${capital ? ` The capital is ${capital.replace(/\.$/, "")}.` : ""}`;
}

/** "3.4 million", for a sentence. */
export function peopleInWords(count: number | null): string | null {
  if (!count || count < 1) return null;
  const compact = formatPopulation(count);
  return compact.replace(/B$/, " billion").replace(/M$/, " million").replace(/^(\d+)K$/, "$1,000");
}
