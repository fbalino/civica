import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";

import { EXAMPLES } from "@/lib/api/contract/examples";
import { officesInContract } from "@/lib/api/contract/offices";
import { shapeCountryDetail } from "@/lib/api/contract/shapes";
import { latestLists } from "@/lib/factbook/heads-lists";
import { highestOf, type LeaderRow } from "./leaders";
import { readOfficeholders } from "./officeholders";
import { principalsOf } from "./principals";

/** All 253 places as recorded on December 25, 2026: the CIA World Factbook (public domain) and Wikidata's heads (CC0). */
const PLACES: Record<string, { government: Record<string, unknown> | null; leaders: LeaderRow[] }> = JSON.parse(gunzipSync(readFileSync(new URL("./__fixtures__/places-2026-12-25.json.gz", import.meta.url))).toString("utf8"));
const TODAY = "2026-12-25";
const LISTS = latestLists([]);
const NO_MEDIA = { partyColor: null, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null };
const readingOf = (slug: string) => readOfficeholders({ rows: PLACES[slug].leaders.map((row) => ({ ...NO_MEDIA, ...row })), government: PLACES[slug].government, list: LISTS.get(slug) ?? null, rosterDay: null, today: TODAY });
const inFile = (slug: string) => readingOf(slug).given.filter(({ isCurrent }) => isCurrent);

test("everybody a file has in one of the two highest posts is on the country's page, with the same party and first day", () => {
  const wrong = Object.keys(PLACES).flatMap((slug) => {
    const { posts, given } = readingOf(slug);
    const cards = new Map(principalsOf({ posts, given, government: PLACES[slug].government, today: TODAY }).principals.map((card) => [card.name, card]));
    const holders = highestOf(Object.values(posts));
    return inFile(slug).flatMap(({ personName, partyName, startDate }) => {
      const card = cards.get(personName);
      if (!card) return [`${slug}: ${personName} is on no card`];
      // Of two posts, the card prints the party of the one the sources agree on.
      if (partyName !== null && card.party === null && !card.named) return [`${slug}: ${partyName} of ${personName}`];
      return startDate === card.since || holders.some(({ person, since }) => personName.startsWith(person) && since === startDate) ? [] : [`${slug}: ${personName} since ${startDate}, on the card ${card.since}`];
    });
  });
  assert.deepEqual(wrong, []);
});

test("everybody the page names from the record is in the file", () => {
  const missing = Object.keys(PLACES).flatMap((slug) => {
    const { posts, given } = readingOf(slug);
    const byCia = new Set(Object.values(posts).flatMap((post) => (post ? [...(post.source === "wikidata" ? [] : [post.holder.person]), ...(post.other && post.other.source !== "wikidata" ? [post.other.holder.person] : [])] : [])));
    const names = new Set(inFile(slug).map(({ personName }) => personName));
    return principalsOf({ posts, given, government: PLACES[slug].government, today: TODAY }).principals.filter(({ name }) => !names.has(name) && !byCia.has(name)).map(({ name }) => `${slug}: ${name}`);
  });
  assert.deepEqual(missing, []);
});

test("the rows no file carries are the ones the page gives a reason for", () => {
  const left = Object.keys(PLACES).flatMap((slug) => {
    const names = new Set(inFile(slug).map(({ personName, officeType }) => `${officeType} ${personName}`));
    return PLACES[slug].leaders.filter(({ isCurrent, officeType, personName }) => isCurrent && !names.has(`${officeType} ${personName}`)).map(({ personName, officeType }) => `${slug}: ${personName}, ${officeType}`);
  });
  assert.deepEqual(left, [
    "benin: Patrice Talon, head_of_government",
    "eswatini: Edeupa Yerimin, head_of_government",
    "guyana: Hugo Chávez, head_of_government",
    "san-marino: Denise Bronzetti, head_of_state",
    "san-marino: Italo Righi, head_of_state",
    "switzerland: Swiss Federal Council, head_of_state",
    "switzerland: Swiss Federal Council, head_of_government",
    "tuvalu: Ben Do, head_of_government",
  ]);
  for (const slug of ["guyana", "eswatini", "tuvalu"]) assert.match(readingOf(slug).remarks.join(" "), /The name Wikidata gives for the prime minister is not shown, because the CIA’s list of world leaders/);
  assert.match(readingOf("benin").remarks.join(" "), /Wikidata still has Patrice Talon/);
  assert.match(readingOf("switzerland").remarks.join(" "), /the Swiss Federal Council as a whole/);
  assert.match(readingOf("san-marino").remarks.join(" "), /ended on March 31, 2026/);
});

test("a file has the titles and the parties of the page, and no office under a title only one of its holders can have", () => {
  const one = (slug: string, person: string) => inFile(slug).find(({ personName }) => personName === person)!;
  assert.deepEqual(["Claudia Sheinbaum", "Sitiveni Rabuka", "Maia Sandu"].map((person, i) => one(["mexico", "fiji", "moldova"][i], person).partyName), [null, null, null]);
  assert.equal(one("uruguay", "Yamandú Orsi").partyName, "Broad Front");
  const member = "Member of the Presidency of Bosnia and Herzegovina";
  assert.deepEqual(inFile("bosnia-and-herzegovina").filter(({ officeType }) => officeType === "head_of_state").map(({ personName, officeName, startDate }) => [personName, officeName, startDate]).toSorted(), [["Denis Bećirović", member, "2022-11-16"], ["Željka Cvijanović", member, "2022-11-16"], ["Željko Komšić", member, "2018-11-20"]]);
  assert.equal(readingOf("bosnia-and-herzegovina").titleOf("Chairman of the Presidency of Bosnia and Herzegovina", "head_of_state"), member);
  assert.equal(readingOf("uruguay").titleOf("President of Uruguay", "head_of_state"), "President of Uruguay");
  // A first day the page contests, and one that is only a year.
  assert.equal(one("iraq", "Nizar Amidi").startDate, null);
  assert.ok(inFile("micronesia").some(({ startDate }) => startDate === "2023"));
});

test("a post outside the two highest is left as stored, except one its holder has risen from", () => {
  const row = (personName: string, officeType: string, officeName: string, more: Partial<LeaderRow> = {}): LeaderRow => ({ personName, officeType, officeName, partyName: null, startDate: null, endDate: null, isCurrent: true, ...more });
  const { given } = readOfficeholders({ rows: [row("Ana Sample", "head_of_state", "President of Ardenia", { startDate: "2026-02-01" }), row("Ana SAMPLE", "deputy_head", "Vice Pres."), row("Leo Example", "cabinet", "Min. of Interior", { partyName: "Broad Party" })], government: null, list: null, rosterDay: "2025-12-01", today: TODAY });
  assert.deepEqual(given.map(({ personName, officeName, partyName }) => [personName, officeName, partyName]), [["Ana Sample", "President of Ardenia", null], ["Leo Example", "Min. of Interior", "Broad Party"]]);
});

test("the public API gives the same holders, and an office whose stored holder the page does not name has none", () => {
  const { data } = EXAMPLES.countryDetail;
  const officesIn = (slug: string) => {
    const stored = PLACES[slug].leaders.filter(({ isCurrent }) => isCurrent);
    const reading = readingOf(slug);
    const titles = [...new Map(stored.map(({ officeName, officeType }) => [`${officeType} ${officeName}`, { officeName, officeType }])).entries()];
    const idOf = new Map(PLACES[slug].leaders.map((row, i) => [`${row.officeType} ${row.personName}`, { office: `${row.officeType} ${row.officeName}`, person: String(i) }]));
    const offices = officesInContract("body", {
      offices: titles.map(([id, { officeName, officeType }]) => ({ id, bodyId: "body", name: reading.titleOf(officeName, officeType), officeType, isElected: null, displayOrder: null })),
      heldOffices: new Set(titles.map(([id]) => id)),
      terms: reading.given.filter(({ isCurrent }) => isCurrent).map((row) => { const { office, person } = idOf.get(`${row.officeType} ${row.personName}`)!; return { officeId: office, partyName: row.partyName, startDate: row.startDate, person: { id: person, name: row.personName, photoUrl: null } }; }),
    });
    return shapeCountryDetail({ ...data, government: { executive: [{ ...data.government.executive[0], offices }] } }).government.executive[0].offices;
  };
  const vacated = Object.keys(PLACES).flatMap((slug) => officesIn(slug).filter(({ currentHolder }) => currentHolder === null).map(({ name }) => `${slug}: ${name}`));
  assert.deepEqual(vacated.toSorted(), ["benin: President of the Senate", "eswatini: Prime Minister of Eswatini", "guyana: Prime Minister of Guyana", "san-marino: Head of State", "switzerland: Head of Government", "switzerland: Head of State", "tuvalu: Prime Minister of Tuvalu"]);
  assert.deepEqual(officesIn("bosnia-and-herzegovina").filter(({ type }) => type === "head_of_state").map(({ name, currentHolder }) => [name, currentHolder?.since]), [["Member of the Presidency of Bosnia and Herzegovina", "2022-11-16"]]);
  assert.equal(officesIn("mexico").every(({ currentHolder }) => currentHolder?.party === null), true);
});

test("no public route reads stored officeholders past this reading", () => {
  const routes = globSync("src/app/**/route.ts", { cwd: process.cwd() }).filter((file) => !/\/api\/(?:admin|cron)\//.test(file));
  assert.ok(routes.length > 40);
  const past = routes.filter((file) => /\bgetLeaderTimeline\b|\bgetGovernment(?:Structure|Hierarchy)\b|\bgetWorldLeadersDirectory\b|import \{[^}]*\b(?:persons|terms)\b[^}]*\} from "@\/lib\/db\/schema"/.test(readFileSync(file, "utf8")));
  assert.deepEqual(past, []);
});
