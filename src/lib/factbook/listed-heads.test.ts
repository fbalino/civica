import assert from "node:assert/strict";
import test from "node:test";

import { latestLists } from "./heads-lists";
import { headKind, headRows, readHeads, writeHeads } from "./listed-heads";

test("a title tells a head of state or of government, and no other post that sounds like one", () => {
  for (const title of ["Pres.", "Acting Pres.", "President", "Pres. (Acting)", "Pres. & Min. of Defense", "Pres., Swiss Confederation", "President of the Republic, Head of Government"]) assert.equal(headKind(title), "president", title);
  for (const title of ["Prime Min.", "Premier", "Chancellor", "Head of Govt.", "Prime Minister, First Lord of the Treasury", "Premier, Executive Yuan", "Chairman, Cabinet of Ministers", "Prime Minister and Minister of Finance", "Chmn., Council of Ministers", "President of the Government", "Chairman of the Council of Ministers of Ardenia"]) assert.equal(headKind(title), "premier", title);
  for (const title of ["King", "Emperor", "Sultan", "Prince", "Pope"]) assert.equal(headKind(title), "crown", title);
  for (const title of ["Vice Pres.", "Dep. Prime Min.", "Prime Minister's Chief of Staff", "Pres., Senate", "Pres., Central Bank", "Pres. Legislative Yuan", "Pres. of Zanzibar", "Co-President", "First Dep. Chmn, Cabinet of Ministers", "Lord Chancellor and Sec. of State for Justice", "President of the Constitutional Court", "Min. in the Prime Minister Office", "Chancellor of the Exchequer", "Crown Prince", "Governor Gen.", "Prime Cabinet Secretary"]) assert.equal(headKind(title), null, title);
});

test("the heads of a page are kept in its own words, without a post it calls vacant", () => {
  const heads = headRows([{ title: "Pres.", rawName: "Ana Maria SAMPLE" }, { title: "Vice Pres.", rawName: "Tom EXAMPLE" }, { title: "Prime Min.", rawName: null }]);
  assert.deepEqual(heads, [{ title: "Pres.", name: "Ana Maria SAMPLE" }]);
  assert.deepEqual(readHeads(writeHeads(heads)), heads);
  for (const broken of [null, "", "2026-11-03", "{}", '[{"title":"Pres."}]']) assert.equal(readHeads(broken), null);
});

test("a stored list replaces the captured one from the same day on, and an older one does not", () => {
  const list = (listedOn: string, name: string) => ({ listedOn, readOn: "2026-12-25", heads: [{ title: "Pres.", name }] });
  const captured = new Map([["ardenia", list("2026-11-03", "Captured")]]);
  const read = (listedOn: string) => latestLists([["ardenia", list(listedOn, "Stored")]], captured).get("ardenia")?.heads[0].name;
  assert.deepEqual([read("2026-11-02"), read("2026-11-03"), read("2026-12-01"), latestLists([], captured).get("ardenia")?.heads[0].name], ["Captured", "Stored", "Stored", "Captured"]);
});
