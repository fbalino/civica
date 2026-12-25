/** Places whose English name takes "the" in a sentence: a plural, a union, or a described thing. */
const THE = /^(?:United |Netherlands$|Philippines$|Maldives$|Comoros$|Seychelles$|DRC$|Holy See|Isle of Man$|West Bank$|French Southern|Gaza Strip$)|(?: Republic| Islands(?: \(.*\))?)$/;

/** "the United States", "Germany", "the Bahamas": a stored name as it reads after other words. */
export const inSentence = (name: string): string => (THE.test(name) ? `the ${name}` : name.replace(/^The /, "the "));
