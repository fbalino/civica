import assert from "node:assert/strict";
import test from "node:test";

import { readOfficeholders } from "./officeholders";
import { gapsInPosts, principalsOf } from "./principals";
import { postsFinding } from "./top-posts";

type Rows = Parameters<typeof principalsOf>[0]["given"];
const TODAY = "2026-12-08";
const row = (personName: string, officeType: string, officeName: string, more: Partial<Rows[number]> = {}): Rows[number] => ({
  personName, officeType, officeName, partyName: null, partyColor: null, startDate: null, endDate: null, isCurrent: true, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null, ...more,
});
const read = (rows: Rows, government: unknown = null) => {
  const reading = readOfficeholders({ rows, government, list: null, rosterDay: null, today: TODAY });
  return { finding: postsFinding(reading.posts), ...principalsOf({ ...reading, government, today: TODAY }) };
};
/** A Factbook government section with these two lines. */
const factbook = (state: string, head: string) => ({ "Executive branch": { "chief of state": state, "head of government": head } });

test("one person in both posts is one card, with the portrait and birthday whichever row has them", () => {
  const { principals } = read([
    row("Ana Sample", "head_of_state", "President of Ardenia", { startDate: "2025-03-01", partyName: "Broad Party" }),
    row("Ana Sample", "head_of_government", "President of Ardenia", { startDate: "2025-03-01", photoUrl: "Ana.jpg", dateOfBirth: "1967-06-13" }),
  ]);
  assert.equal(principals.length, 1);
  const [{ name, office, both, party, since, media }] = principals;
  assert.deepEqual([name, office, both, party, since, media.photoUrl, media.dateOfBirth], ["Ana Sample", "Head of state and government", true, "Broad Party", "2025-03-01", "Ana.jpg", "1967-06-13"]);
});

test("a start nobody recorded stays unknown, and former holders are not in office", () => {
  const { principals } = read([row("Ana Sample", "head_of_state", "Monarch of Ardenia"), row("Leo Example", "head_of_government", "Prime Minister of Ardenia", { startDate: "2024-07-05" }), row("Mia Former", "head_of_government", "Prime Minister of Ardenia", { startDate: "2020-07-05", isCurrent: false })]);
  assert.deepEqual(principals.map(({ name, since }) => [name, since]), [["Ana Sample", null], ["Leo Example", "2024-07-05"]]);
});

test("posts outside the cabinet are kept under their own names, and ministers are left to the cabinet list", () => {
  const { others } = read([row("Ada Bank", "central_bank", "Governor, Central Bank"), row("Ben Interior", "cabinet", "Min. of Interior"), row("Cleo Vice", "deputy_head", "Vice Pres.")]);
  assert.deepEqual(others, [{ label: "Central bank", people: [{ name: "Ada Bank", role: "Governor, Central Bank" }] }]);
});

test("an empty post on the current roster is a vacancy, and a title the roster dropped is not", () => {
  const office = (id: string, name: string, officeType: string, displayOrder: number | null) => ({ id, name, officeType, displayOrder }) as Parameters<typeof gapsInPosts>[0]["offices"][number];
  const held = (officeId: string) => ({ term: { officeId } }) as Parameters<typeof gapsInPosts>[0]["currentTerms"][number];
  const offices = [office("a", "Min. of Planning", "cabinet", 2), office("b", "Min. of Old Affairs", "cabinet", null), office("c", "Min. of Interior", "cabinet", 1)];
  assert.deepEqual(gapsInPosts({ offices, currentTerms: [held("c")] }), { vacant: ["Planning"], isUnsourced: false });
  assert.equal(gapsInPosts({ offices, currentTerms: [held("b"), held("c")] }).isUnsourced, true);
});

test("nobody whose term is over has a card, and somebody only the Factbook names has one", () => {
  const { finding, principals } = read([row("Old Captain", "head_of_state", "Captain Regent of Fixturia", { startDate: "2025-04-01" })], factbook("co-chiefs of state Captain Regent Ana SAMPLE and Captain Regent Leo EXAMPLE (for the period 1 October 2025 - 31 March 2026)", "Secretary of State Mia PLACE (since 8 January 2020)"));
  assert.equal(finding, "Mia Place is Secretary of State");
  assert.deepEqual(principals.map(({ name, office, since }) => [name, office, since]), [["Mia Place", "Secretary of State", "2020-01-08"]]);
});

test("where the sources name two people for a post, the title says so", () => {
  const { finding, principals } = read([row("Ana Regent", "head_of_state", "King of Fixturia", { startDate: "2015-01-23" }), row("Ana Regent", "head_of_government", "Prime Minister", { startDate: "2015-01-23" })], factbook("King Ana REGENT (since 23 January 2015)", "Prime Minister Leo PRINCE (since 27 September 2022)"));
  assert.equal(finding, "Ana Regent is King, and the sources differ on who is head of government");
  // Both have a card that says who names them. What nobody disputes stays hers without a remark.
  assert.deepEqual(principals.map(({ name, office, named, since }) => [name, office, named, since]), [
    ["Ana Regent", "King of Fixturia", { by: "wikidata", as: "head of government" }, "2015-01-23"],
    ["Leo Prince", "Prime Minister", { by: "cia", as: "head of government" }, "2022-09-27"],
  ]);
});

test("a son whose name holds his father's has a card of his own, and one person under two spellings has one", () => {
  const cards = (rows: Rows, government: unknown) => read(rows, government).principals.map(({ name, named }) => [name, named?.by, named?.as]);
  const king = (type: string, office: string) => row("Salman bin Example Al Sample", type, office, { startDate: "2015-01-23" });
  assert.deepEqual(cards([king("head_of_state", "King of Fixturia"), king("head_of_government", "King of Fixturia")], factbook("King and Prime Minister SALMAN bin Example Al Sample (since 23 January 2015)", "Crown Prince and Prime Minister MUHAMMAD bin Salman bin Example Al Sample (since 27 September 2022)")), [
    ["Salman bin Example Al Sample", "wikidata", "head of government"],
    ["Muhammad bin Salman bin Example Al Sample", "cia", "head of government"],
  ]);
  assert.deepEqual(cards([row("Ana Sample", "head_of_state", "President of Ardenia", { startDate: "2025-01-07" }), row("Tom Before", "head_of_government", "President of Ardenia", { startDate: "2017-01-07" })], factbook("President Ana Maria SAMPLE (since 7 January 2025)", "President Ana Maria SAMPLE (since 7 January 2025)")), [
    ["Ana Sample", "cia", "head of government"],
    ["Tom Before", "wikidata", "head of government"],
  ]);
});

test("a post stored under a title that names no office goes by what it is", () => {
  const { finding, principals } = read([row("Nia Sample", "head_of_state", "Padre y esposo Coughlan", { startDate: "2023-02-28" })]);
  assert.equal(finding, "Nia Sample is head of state");
  assert.equal(principals[0].office, "Head of State");
});
