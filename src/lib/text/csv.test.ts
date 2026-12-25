import assert from "node:assert/strict";
import test from "node:test";

import { parseCsvLine } from "./csv";

test("reads publisher rows with quoted commas, doubled quotes and CRLF endings", () => {
  // UNDP names its economies with commas.
  assert.deepEqual(parseCsvLine('HKG,"Hong Kong, China (SAR)",0.956\r'), [
    "HKG",
    "Hong Kong, China (SAR)",
    "0.956",
  ]);
  // FAO writes M49 codes with a leading apostrophe and quotes every cell.
  assert.deepEqual(parseCsvLine(`"21","'076","Brazil","","1000 ha"`), [
    "21",
    "'076",
    "Brazil",
    "",
    "1000 ha",
  ]);
  assert.deepEqual(parseCsvLine('"the ""Free"" list",1'), ['the "Free" list', "1"]);
});

test("keeps empty cells, including the last one", () => {
  assert.deepEqual(parseCsvLine("a,,c,"), ["a", "", "c", ""]);
  assert.deepEqual(parseCsvLine(""), [""]);
});
