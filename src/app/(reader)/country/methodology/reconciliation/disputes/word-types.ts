/** What `words.ts` works out on the server and the log shows in the browser. */
export interface SideWords {
  publisher: string;
  value: string;
  when: string | null;
}

export interface DisputeWords {
  fact: string;
  a: SideWords;
  b: SideWords;
}
