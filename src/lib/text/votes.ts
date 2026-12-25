/**
 * "presidential and Senate elections": a kind of vote loses its capital inside
 * a sentence, and the name of a body keeps it.
 */
export const insideSentence = (votes: string): string =>
  votes.replace(/^(?:Presidential|Parliamentary|Legislative|General|National|Vote)(?=$|,| and | elections?\b| for )/, (word) => word.toLowerCase());
