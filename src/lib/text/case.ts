/** The text with its first letter as a capital, the rest as written. */
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The text with its first letter small, for the middle of a sentence. An abbreviation such as "UN" stays as it is. */
export const lowerFirst = (text: string): string => (/^\p{Lu}{2}/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
