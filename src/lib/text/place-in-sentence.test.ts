import assert from "node:assert/strict";
import test from "node:test";

import { inSentence } from "./place-in-sentence";

test("a place takes 'the' in a sentence only where English gives it one", () => {
  for (const name of ["United States", "United Kingdom", "Netherlands", "Central African Republic", "Solomon Islands", "Falkland Islands (Islas Malvinas)", "Holy See (Vatican City)"]) assert.equal(inSentence(name), `the ${name}`);
  assert.equal(inSentence("The Bahamas"), "the Bahamas");
  for (const name of ["Germany", "Côte d'Ivoire", "Trinidad and Tobago", "Congo (Brazzaville)", "Iceland", "Ireland", "Norfolk Island"]) assert.equal(inSentence(name), name);
});
