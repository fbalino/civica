import assert from "node:assert/strict";
import test from "node:test";

import { newInOffice, officeRecords, topOffices } from "./officeholders";

type Row = Parameters<typeof officeRecords>[0][number];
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

type Printed = Record<string, { state?: string; government?: string }>;
const heads = (text: Printed) => new Map(Object.entries(text).map(([id, { state, government }]) => [id, { government: { "Executive branch": { "chief of state": state, "head of government": government } } }]));
const read = (rows: Row[], text: Printed = {}, lists: Parameters<typeof officeRecords>[3] = new Map()) => officeRecords(rows, heads(text), "2026-12-25", lists);

const SPLIT = [row("China", "head_of_state", "Ana", "President of the People's Republic of China", "2013-03-14"), row("China", "head_of_government", "Bo", "Premier of the People's Republic of China", "2023-03-11")];
const DUAL = [row("Mexico", "head_of_state", "Cai", "President of Mexico", "2024-10-01"), row("Mexico", "head_of_government", "Cai", "President of Mexico", "2024-09-30")];

test("one person in both offices is one entry, and two days of one inauguration are the one the country's page gives", () => {
  assert.deepEqual(topOffices(read([...SPLIT, ...DUAL]), "Mexico"), [{ role: "Head of state and government", name: "Cai", title: "President", since: "2024-10-01" }]);
  const apart = [row("Angola", "head_of_state", "Dan", "President of Angola", "2017-08-23"), row("Angola", "head_of_government", "Dan", "President of Angola", "2017-09-26")];
  assert.equal(topOffices(read(apart), "Angola")[0].since, "2017");
});

test("two people keep their own offices, without the country's name repeated", () => {
  assert.deepEqual(topOffices(read(SPLIT), "China").map(({ role, title, since }) => [role, title, since]), [
    ["Head of state", "President", "2013-03-14"],
    ["Head of government", "Premier", "2023-03-11"],
  ]);
  const [chair] = topOffices(read([row("Bosnia", "head_of_government", "Dee", "Chairman of the Council of Ministers of Bosnia", "2022-12-28")]), "Bosnia");
  assert.equal(chair.title, "Chairman of the Council of Ministers");
});

test("a term that is over makes nobody an officeholder, and a title that names no office is not printed", () => {
  const captains = { "San Marino": { state: "co-chiefs of state Captain Regent Ana SAMPLE and Captain Regent Leo EXAMPLE (for the period 1 October 2025 - 31 March 2026)" } };
  assert.deepEqual(read([row("San Marino", "head_of_state", "Old Captain", "Captain Regent", "2025-04-01")], captains), []);
  assert.equal(read([row("Cyprus", "head_of_state", "Nia", "Padre y esposo Coughlan", "2023-02-28")])[0].officeName, "Head of state");
});

test("the newest come first, one entry a person, and nobody who has not started", () => {
  const list = newInOffice(read([...SPLIT, ...DUAL, row("Peru", "head_of_state", "Jo", "President of Peru", "2027-01-01")]), { today: "2026-12-25", count: 2 });
  assert.deepEqual(list.map(({ name, office, start }) => [name, office, start]), [
    ["Cai", "Head of state and government", "2024-10-01"],
    ["Bo", "Head of government", "2023-03-11"],
  ]);
});

test("contradicted leaders and refuted start dates are excluded from newInOffice", () => {
  const rows = [
    row("Ardenia", "head_of_state", "Ana Sample", "President of Ardenia", "2022-10-17"),
    row("Ardenia", "head_of_government", "Tom Example", "Prime Minister of Ardenia", "2022-10-27"),
    row("Borduria", "head_of_government", "Leo Third", "Prime Minister of Borduria", "2024-02-01"),
  ];
  const list = { listedOn: "2026-11-03", readOn: "2026-12-25", heads: [{ title: "Pres.", name: "Ana SAMPLE" }, { title: "Prime Min.", name: "Mia NEWCOMER" }] };
  const records = read(rows, { Ardenia: { state: "President Leo BEFORE (since 13 October 2022)", government: "Prime Minister Tom EXAMPLE (since 27 October 2022)" } }, new Map([[rows[0].jurisdictionSlug, list]]));
  assert.deepEqual(records.map(({ personName, start }) => [personName, start]), [["Ana Sample", null], ["Tom Example", "2022-10-27"], ["Leo Third", "2024-02-01"]]);
  assert.deepEqual(newInOffice(records, { today: "2026-12-25", count: 5 }).map(({ name }) => name), ["Leo Third"]);
});

test("January 1 stays a day where the Factbook gives it too, and a label that names no office is not printed", () => {
  const [lula, cyprus] = read([row("Brazil", "head_of_state", "Luiz Inácio Lula da Silva", "President of Brazil", "2023-01-01"), row("Cyprus", "head_of_government", "Nicos Christodoulides", "Padre y esposo", "2023-02-28")], {
    Brazil: { state: "President Luiz In&aacute;cio LULA da Silva (since 1 January 2023)" },
  });
  assert.equal(lula.start, "2023-01-01");
  assert.equal(cyprus.officeName, "Head of government");
});
