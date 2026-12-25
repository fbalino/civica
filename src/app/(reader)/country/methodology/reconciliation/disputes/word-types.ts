/** What `words.ts` works out on the server and the log shows in the browser. */
export interface SideWords {
  /** In a list: "World Bank". */
  publisher: string;
  /** In a sentence: "the World Bank". */
  said: string;
  value: string;
  when: string | null;
  /** This is the figure the site shows for the fact. */
  shown: boolean;
}

export interface DisputeWords {
  fact: string;
  a: SideWords;
  b: SideWords;
  /** Why the conflict was raised, with the figures of that day. Null when the record has none this page can read. */
  raised: string | null;
}
