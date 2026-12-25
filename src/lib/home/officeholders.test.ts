import assert from "node:assert/strict";
import test from "node:test";

import { governmentStarts, newInOffice, topOffices } from "./officeholders";

type Row = Parameters<typeof topOffices>[0][number];
const row = (country: string, officeType: Row["officeType"], personName: string, officeName: string, startDate: string | null, jurisdictionStatus = "sovereign_state"): Row => ({
  personId: personName,
  personName,
  officeName,
  officeType,
  startDate,
  jurisdictionId: country,
  jurisdictionName: country,
  jurisdictionSlug: country.toLowerCase(),
  jurisdictionStatus,
});

const SPLIT = [row("China", "head_of_state", "Ana", "President of the People's Republic of China", "2013-03-14"), row("China", "head_of_government", "Bo", "Premier of the People's Republic of China", "2023-03-11")];
const DUAL = [row("Mexico", "head_of_state", "Cai", "President of Mexico", "2024-10-01"), row("Mexico", "head_of_government", "Cai", "President of Mexico", "2024-09-30")];

test("one person in both offices is one entry, dated only as far as the two records agree", () => {
  assert.deepEqual(topOffices([...SPLIT, ...DUAL], "Mexico"), [{ role: "Head of state and government", name: "Cai", title: "President", since: "2024" }]);
});

test("two people keep their own offices, without the country's name repeated", () => {
  assert.deepEqual(topOffices(SPLIT, "China").map(({ role, title, since }) => [role, title, since]), [
    ["Head of state", "President", "2013-03-14"],
    ["Head of government", "Premier", "2023-03-11"],
  ]);
  const [chair] = topOffices([row("Bosnia", "head_of_government", "Dee", "Chairman of the Council of Ministers of Bosnia", "2022-12-28")], "Bosnia");
  assert.equal(chair.title, "Chairman of the Council of Ministers");
});

test("a country with two presidents on record is left out of the count and named", () => {
  const rows = [
    ...SPLIT,
    row("Ghana", "head_of_state", "Eli", "President of Ghana", "2025-01-07"),
    row("Ghana", "head_of_government", "Fay", "president", "2017-01-01"),
    row("Togo", "head_of_state", "Gus", "President of Togo", "2025-05-03"),
    row("Togo", "head_of_government", "Hal", "President of the Council of Ministers of Togo", "2025-05-03"),
    row("Kosovo", "head_of_government", "Ivy", "Prime Minister of Kosovo", "2021-03-22", "disputed_or_limited_recognition"),
  ];
  const { people, leftOut } = governmentStarts(rows);
  assert.deepEqual(leftOut, ["Ghana"]);
  assert.deepEqual(people.map(({ name }) => name), ["Bo", "Hal"]);
});

test("the newest come first, one entry a person, and nobody who has not started", () => {
  const list = newInOffice([...SPLIT, ...DUAL, row("Peru", "head_of_state", "Jo", "President of Peru", "2027-01-01")], { today: "2026-12-25", count: 2 });
  assert.deepEqual(list.map(({ name, office, start }) => [name, office, start]), [
    ["Cai", "Head of state and government", "2024-10-01"],
    ["Bo", "Head of government", "2023-03-11"],
  ]);
});
