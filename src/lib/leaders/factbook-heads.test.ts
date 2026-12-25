import assert from "node:assert/strict";
import test from "node:test";

import { isSamePerson, isSucceeded, readFactbookHead } from "./factbook-heads";

const head = (text: string) => {
  const found = readFactbookHead(text);
  assert.ok(found, text);
  return found;
};

test("reads the name after the title, and the start as exactly as it is printed", () => {
  assert.deepEqual(readFactbookHead("Prime Minister Navin RAMGOOLAM (since 13 November 2024)"), { name: "Navin RAMGOOLAM", since: "2024-11-13" });
  assert.deepEqual(readFactbookHead("Prime Minister ABIY Ahmed Ali (since April 2018)"), { name: "ABIY Ahmed Ali", since: "2018-04" });
  assert.deepEqual(readFactbookHead("Prime Minister ANUTIN Charnvirakul (since 5 Sep 2025)"), { name: "ANUTIN Charnvirakul", since: "2025-09-05" });
  assert.deepEqual(readFactbookHead("Taoiseach (Prime Minister) Michael MARTIN (since 23 January 2025)"), { name: "Taoiseach Michael MARTIN", since: "2025-01-23" });
});

test("a deputy, a council, and a text without a plain date name no head", () => {
  for (const text of ["Vice President Constantino CHIWENGA (since 11 September 2023)", "President (vacant)", "overall Taliban Leader HAYBATULLAH Akhundzada is the [so-called] Amir", "", null]) {
    assert.equal(readFactbookHead(text), null, String(text));
  }
});

test("one person is known under two spellings", () => {
  for (const [name, start, text] of [
    ["Adylbek Kasymaliev", "2024-12-16", "Chairman of the Cabinet of Ministers Adylbek KASYMALIYEV (since 18 December 2024)"],
    ["Moctar Ould Djay", "2024-08-02", "Prime Minister Moctar Ould DIAY (since 2 August 2024)"],
    ["Salem Saleh bin Braik", "2025-05-03", "Prime Minister Salim Salih BIN BURAYK (since 9 May 2025)"],
    ["Abd al-Hamid Al-Dabiba", "2021-02-05", "GNU Interim Prime Minister Abd-al-Hamid DUBAYBAH (since 5 February 2021)"],
    ["Jonas Gahr Støre", "2021-10-14", "Prime Minister Jonas Gahr STORE (since 14 October 2021)"],
    ["Pedro Sánchez", "2018-06-02", "President of the Government of Spain (prime minister-equivalent) Pedro SANCHEZ PEREZ-CASTEJON (since 2 June 2018)"],
    ["Li Qiang", "2023-03-11", "Premier LI Qiang (since 11 March 2023)"],
  ] as const) {
    assert.ok(isSamePerson(name, head(text), start), name);
  }
});

test("a shared family name or a shared day does not make two people one", () => {
  assert.ok(!isSamePerson("Salman bin Abdulaziz Al Saud", head("Crown Prince and Prime Minister MUHAMMAD BIN SALMAN bin Abd al-Aziz Al Saud (since 27 September 2022)"), "2015-01-23"));
  assert.ok(!isSamePerson("Sabah Al-Khalid Al-Sabah", head("Prime Minister AHMAD ABDULLAH Al-Ahmad al Sabah (since 15 May 2024)"), null));
  assert.ok(!isSamePerson("Hugo Chávez", head("President Mohammed Irfaan ALI (since 2 August 2020)"), "2020-08-02"));
});

test("only somebody who came on the same day or later has succeeded the person on record", () => {
  const later = head("Prime Minister Judith SUMINWA Tuluka (since 29 May 2024)");
  assert.ok(isSucceeded("Ilunga Ilunkamba Sylvestre", "2019-09-07", later));
  assert.ok(isSucceeded("Ilunga Ilunkamba Sylvestre", null, later));
  assert.ok(!isSucceeded("Andy Burnham", "2026-07-20", head("Prime Minister Keir STARMER (since 5 July 2024)")));
  assert.ok(!isSucceeded("Somebody", "2020-01-02", null));
});
