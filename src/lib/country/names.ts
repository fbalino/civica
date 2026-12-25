import { fieldOf } from "./factbook-government";

interface NameForm {
  value: string;
  languageTag: string;
  nameRole: string;
}

const letters = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}]+/gu, " ").trim();
const longForm = (government: unknown, field: string) => {
  const text = fieldOf(government, "Country name", field);
  // "Islamic Republic of Sample (prior to 15 August 2021); current country name disputed" is not a name to print as one.
  return text && !/^none\b/i.test(text) && !/disputed|formerly|prior to/i.test(text) ? text.replace(/;\s*note\b.*$/i, "").replace(/\s*\((?:phonetic transliteration|translated as [^)]*)\)/i, "") : null;
};

/**
 * The full names of a place in English and in its own languages. Wikidata's
 * "official name" lists it in any language somebody added, so those stand only
 * where the Factbook has no long form, and then only in English and in the
 * place's own language.
 */
export function officialNames(government: unknown, forms: readonly NameForm[]): { names: { value: string; languageTag: string | null }[]; source: "cia" | "wikidata" } | null {
  const tagOf = (value: string) => forms.find((form) => letters(form.value) === letters(value.replace(/\s*\([^)]*\)$/, "")))?.languageTag ?? null;
  const english = longForm(government, "conventional long form");
  const local = longForm(government, "local long form");
  const printed = [...(english ? [english] : []), ...(local ?? "").split(/\s*[/;]\s*(?=\p{Lu})(?![^()]*\))/u).filter((value) => value && letters(value.replace(/\s*\([^)]*\)$/, "")) !== letters(english ?? ""))];
  if (printed.length > 0) return { names: printed.map((value) => ({ value, languageTag: value === english ? "en" : tagOf(value) })), source: "cia" };
  const own = forms.find(({ nameRole }) => nameRole === "native")?.languageTag;
  const recorded = forms.filter(({ nameRole, languageTag }) => nameRole === "official" && (languageTag === "en" || languageTag === own));
  return recorded.length > 0 ? { names: recorded.map(({ value, languageTag }) => ({ value, languageTag })), source: "wikidata" } : null;
}
