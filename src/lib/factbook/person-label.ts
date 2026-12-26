import { samePerson } from "@/lib/country/leaders";

/**
 * Whether the English label of a person in Wikidata can be believed. Anybody
 * can write one, and a prank can stand for months where few people read the
 * item. The title of the person's Wikipedia article and the labels in other
 * languages are other people's words for the same item: a label that has not
 * one name in common with any of them is not used.
 */
export interface PersonNames {
  /** The title of the article in the English Wikipedia: "Ana Sample (politician)". */
  title: string | null;
  /** The labels in other languages written in Latin letters. */
  labels: readonly string[];
}

/** The languages whose labels a name is held against. "mul" is Wikidata's own label for all of them. */
export const COMPARED_LANGUAGES = ["mul", "fr", "de", "es", "pt", "it", "nl"] as const;

const isAlike = (label: string, other: string) => samePerson({ person: label, since: null }, { person: other, since: null });
const withoutRemark = (title: string) => title.replace(/\s*\([^)]*\)$/, "");

/** The name to store, and the label it replaces where that one was refused. Without anything to compare, the label stands. */
export function believedName(label: string, { title, labels }: PersonNames): { name: string; refused: string | null } {
  const others = [...(title ? [withoutRemark(title)] : []), ...labels.map(withoutRemark)];
  return others.length === 0 || others.some((other) => isAlike(label, other)) ? { name: label, refused: null } : { name: others[0], refused: label };
}
