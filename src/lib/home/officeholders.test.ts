import assert from "node:assert/strict";
import test from "node:test";

import { governmentStarts, newInOffice, officeRecords, topOffices } from "./officeholders";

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

test("a country with two presidents on record is left out of the count and named", () => {
  const rows = [
    ...SPLIT,
    row("Ghana", "head_of_state", "Eli", "President of Ghana", "2025-01-07"),
    row("Ghana", "head_of_government", "Fay", "president", "2017-01-01"),
    row("Togo", "head_of_state", "Gus", "President of Togo", "2025-05-03"),
    row("Togo", "head_of_government", "Hal", "President of the Council of Ministers of Togo", "2025-05-03"),
    row("Kosovo", "head_of_government", "Ivy", "Prime Minister of Kosovo", "2021-03-22", "disputed_or_limited_recognition"),
  ];
  const { people, leftOut } = governmentStarts(read(rows));
  assert.deepEqual(leftOut, { twoPresidents: ["Ghana"], contradicted: [] });
  assert.deepEqual(people.map(({ name }) => name), ["Bo", "Hal"]);
});

test("the newest come first, one entry a person, and nobody who has not started", () => {
  const list = newInOffice(read([...SPLIT, ...DUAL, row("Peru", "head_of_state", "Jo", "President of Peru", "2027-01-01")]), { today: "2026-12-25", count: 2 });
  assert.deepEqual(list.map(({ name, office, start }) => [name, office, start]), [
    ["Cai", "Head of state and government", "2024-10-01"],
    ["Bo", "Head of government", "2023-03-11"],
  ]);
});

test("a country is left out and named where the Factbook names somebody else for the same time", () => {
  const pm = (country: string, name: string, start: string | null) => row(country, "head_of_government", name, `Prime Minister of ${country}`, start);
  const { people, leftOut } = governmentStarts(
    read([pm("Guyana", "Hugo Chávez", "2020-08-02"), pm("Nepal", "Pushpa Kamal Dahal", "2022-12-26"), pm("Zambia", "Edgar Lungu", null), pm("Hungary", "Péter Magyar", "2026-05-09"), pm("Qatar", "Mohammed bin Abdulrahman Al Thani", "2023-01-01")], {
      Guyana: { government: "President Mohammed Irfaan ALI (since 2 August 2020)" },
      Nepal: { government: "Prime Minister Sushila KARKI (since 12 September 2025)" },
      Zambia: { government: "President Hakainde HICHILEMA (since 24 August 2021)" },
      Hungary: { government: "Prime Minister Viktor ORBAN (since 29 May 2010)" },
      Qatar: { government: "Prime Minister and Foreign Minister MUHAMMAD bin Abd al-Rahman Al Thani (since 7 March 2023)" },
    }),
  );
  assert.deepEqual(leftOut, { twoPresidents: [], contradicted: ["Guyana", "Nepal", "Zambia"] });
  // The record has January 1 for a start the Factbook dates in March: its day stands, as on the country's page.
  assert.deepEqual(people.map(({ name, start }) => [name, start]), [["Péter Magyar", "2026-05-09"], ["Mohammed bin Abdulrahman Al Thani", "2023-03-07"]]);
});

test("a country is left out where a list of the CIA newer than its Factbook names somebody else, and a refuted first day is not repeated", () => {
  const rows = [
    row("Ardenia", "head_of_state", "Ana Sample", "President of Ardenia", "2022-10-17"),
    row("Ardenia", "head_of_government", "Tom Example", "Prime Minister of Ardenia", "2022-10-27"),
    row("Borduria", "head_of_government", "Leo Third", "Prime Minister of Borduria", "2024-02-01"),
  ];
  const list = { listedOn: "2026-11-03", readOn: "2026-12-25", heads: [{ title: "Pres.", name: "Ana SAMPLE" }, { title: "Prime Min.", name: "Mia NEWCOMER" }] };
  const records = read(rows, { Ardenia: { state: "President Leo BEFORE (since 13 October 2022)", government: "Prime Minister Tom EXAMPLE (since 27 October 2022)" } }, new Map([[rows[0].jurisdictionSlug, list]]));
  const { people, leftOut } = governmentStarts(records);
  assert.deepEqual([people.map(({ name }) => name), leftOut.contradicted], [["Leo Third"], ["Ardenia"]]);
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

test("a head of government is dated and named as on the country's page, where the record has no day or a council", () => {
  const { people } = governmentStarts(
    read([row("Ardenia", "head_of_government", "Ana Sample", "Prime Minister of Ardenia", null), row("Borduria", "head_of_state", "Bordurian Federal Council", "head of state", null), row("Borduria", "head_of_government", "Bordurian Federal Council", "head of government", null)], {
      Ardenia: { government: "Prime Minister Ana SAMPLE (since 10 September 2013)" },
      Borduria: { state: "President of the Confederation Leo EXAMPLE (since 1 January 2026)", government: "President of the Confederation Leo EXAMPLE (since 1 January 2026)" },
    }),
  );
  assert.deepEqual(people.map(({ name, start }) => [name, start]), [["Ana Sample", "2013-09-10"], ["Leo Example", "2026-01-01"]]);
});
