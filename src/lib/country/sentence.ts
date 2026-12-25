import { joinWords } from "@/lib/charts/words";
import { formatPopulation } from "@/lib/i18n/presentation";
import type { GovernmentReading } from "./powers";

const article = (word: string) => (/^(?:[aeio]|un(?!i| ))/i.test(word) ? "An" : "A");

/**
 * The place in a sentence, from its population, its continent and its capital.
 * It never opens with the name, which the page has just said and which English
 * gives an article for some places and not for others. A place that is not a
 * sovereign state is called what it is; the form of a state's government is in
 * the masthead.
 */
export function placeInWords({ people, continent, capital, status, isState }: { people: string | null; continent: string | null; capital: string | null; status: string; isState: boolean }): string {
  if (isState && people) return `Home to ${people} people${continent ? ` in ${continent}` : ""}.${capitalsInWords(capital)}`;
  const kind = status.charAt(0).toLowerCase() + status.slice(1);
  const first = `${/^the /i.test(kind) ? "" : `${article(kind)} `}${kind.replace(/^un /i, "UN ")}${people ? ` of ${people} people` : ""}${continent ? ` in ${continent}` : ""}.`;
  return `${first.charAt(0).toUpperCase()}${first.slice(1)}${capitalsInWords(capital)}`;
}

/**
 * "La Paz (administrative capital); Sucre (constitutional capital)" as a
 * sentence. Remarks stay in the Almanac, where the whole line is.
 */
export function capitalsInWords(printed: string | null): string {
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

/**
 * Who stands at the top and what the legislature is, for the line under the
 * masthead's class: "The president is head of state and government. The
 * General Assembly has two chambers." Only what the source names.
 */
export function systemInWords({ bodies }: Pick<GovernmentReading, "bodies">): string {
  const named = (id: string) => {
    const name = bodies.find((body) => body.id === id)?.name;
    return name && !name.startsWith("Head of") ? `the ${name.charAt(0).toLowerCase()}${name.slice(1)}` : null;
  };
  const [chief, head] = [named("chief"), named("head")];
  const hasHead = bodies.some(({ id }) => id === "head");
  const top = chief && !hasHead ? `${chief} is head of state and government` : chief && head ? `${chief} is head of state, and ${head} heads the government` : null;
  const legislature = bodies.find(({ id }) => id === "legislature");
  const chambers = legislature ? `${legislature.name === "Parliament" ? "parliament" : `the ${legislature.name.replace(/^the /i, "")}`} has ${legislature.chambers ? "two chambers" : "one chamber"}` : null;
  return [top, chambers].filter((part) => part !== null).map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}.`).join(" ");
}
