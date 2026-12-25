import assert from "node:assert/strict";
import test from "node:test";

import { layoutGovernment } from "@/components/charts/power/government";
import { governmentFinding, readGovernment } from "./powers";

const text = (value: string) => ({ text: value });

/** A republic written in the Factbook's usual phrases. */
const republic = (changes: { process?: string; cabinet?: string; judges?: string; courts?: string; seats?: string } = {}) => ({
  Suffrage: text("18 years of age; universal"),
  "Executive branch": {
    "chief of state": text("President Ana SAMPLE (since 1 March 2025)"),
    "head of government": text("Prime Minister Leo EXAMPLE (since 2 April 2025)"),
    "election/appointment process": text(changes.process ?? "president directly elected by absolute-majority popular vote in 2 rounds, if needed, for a 5-year term (eligible for a second term); prime minister nominated by the president, confirmed by the National Assembly"),
    cabinet: text(changes.cabinet ?? "Council of Ministers appointed by the president on the advice of the prime minister"),
  },
  "Legislative branch": { "legislature name": text("National Assembly"), "number of seats": text(changes.seats ?? "99 (all directly elected)") },
  "Judicial branch": {
    "highest court(s)": text(changes.courts ?? "Supreme Court (consists of 9 judges)"),
    "judge selection and term of office": text(changes.judges ?? "judges nominated by the president and appointed by two-thirds vote of the National Assembly; judges serve until age 70"),
  },
});

const lines = (government: unknown) => readGovernment(government).powers.map(({ by, verb, body, how }) => [by, verb, body, how].filter(Boolean).join(" "));
const origin = (government: unknown, id: string) => readGovernment(government).bodies.find((body) => body.id === id)?.origin;

test("every power the source states becomes a line, and none it does not", () => {
  assert.deepEqual(lines(republic()).sort(), [
    "chief appoints cabinet",
    "chief nominates court",
    "chief nominates head",
    "head advises on cabinet",
    "legislature appoints court by two thirds of votes",
    "legislature confirms head",
    "voters elects chief directly, in two rounds if needed",
    "voters elects legislature directly",
  ]);
  const { bodies, powers } = readGovernment(republic());
  assert.doesNotThrow(() => layoutGovernment(bodies, powers));
  assert.equal(governmentFinding({ bodies, powers }), "Voters elect the president and the National Assembly, and the president nominates the prime minister");
});

test("custom, conditions and unknown actors stay in the source's words", () => {
  for (const process of [
    "following legislative elections, the leader of the majority party usually becomes prime minister",
    "prime minister appointed by the president after consultation with party leaders",
    "previously, the prime minister was appointed by the president",
    "prime minister appointed by the president and the commander-in-chief",
  ]) {
    const government = republic({ process });
    assert.equal(lines(government).some((line) => line.endsWith(" head")), false, process);
    assert.equal(origin(government, "head"), process.charAt(0).toUpperCase() + process.slice(1));
  }
});

test("a clause with one phrase that cannot be read gives no line at all", () => {
  const government = republic({ cabinet: "Council of Ministers appointed by the president and overseen by the prime minister" });
  assert.equal(lines(government).some((line) => line.endsWith(" cabinet")), false);
  assert.equal(origin(government, "cabinet"), "Council of Ministers appointed by the president and overseen by the prime minister");
});

test("a court is drawn only when the source names one highest court", () => {
  const government = republic({ courts: "Supreme Court (consists of 9 judges); Constitutional Court (consists of 5 judges)" });
  assert.equal(readGovernment(government).bodies.some(({ id }) => id === "court"), false);
});

test("an electoral college has its own box, with the people the source puts in it", () => {
  const government = republic({ process: "president indirectly elected by an electoral college consisting of members of both houses for a 5-year term" });
  assert.ok(lines(government).includes("other-electoral-college elects chief"));
  assert.equal(origin(government, "other-electoral-college"), "Consists of members of both houses");
});

test("seats filled in several ways are counted, not rounded up to an elected chamber", () => {
  assert.ok(lines(republic({ seats: "22 (15 directly elected; 7 appointed)" })).includes("voters elects legislature 15 of 22 seats"));
  assert.match(governmentFinding(readGovernment(republic({ seats: "22 (15 directly elected; 7 appointed)" }))), /^Voters elect the president and part of the National Assembly,/);
  const appointed = republic({ seats: "81 (all appointed)" });
  assert.equal(lines(appointed).some((line) => line.endsWith(" legislature")), false);
  assert.equal(origin(appointed, "legislature"), "All members are appointed");
});

test("a hereditary monarchy and a missing section claim nothing more", () => {
  const monarchy = { "Executive branch": { "chief of state": text("King LEO III (since 1 May 2001)"), "head of government": text("Prime Minister Ana SAMPLE (since 2 April 2025)"), "election/appointment process": text("the monarchy is hereditary") } };
  assert.deepEqual([origin(monarchy, "chief"), origin(monarchy, "head"), lines(monarchy)], ["Hereditary", "The source does not say how it is filled", []]);
  assert.deepEqual(readGovernment(undefined), { bodies: [], powers: [], read: [], unread: [], quotes: [] });
});

test("a parliament with one elected chamber is not called elected", () => {
  const government = {
    ...republic({ process: "the monarchy is hereditary" }),
    "Legislative branch": { "legislature name": text("Parliament") },
    "Legislative branch - lower chamber": { "chamber name": text("House of Commons"), "number of seats": text("650 (all directly elected)") },
    "Legislative branch - upper chamber": { "chamber name": text("House of Lords"), "number of seats": text("800 (all appointed)") },
  };
  assert.equal(governmentFinding(readGovernment(government)), "Voters elect the House of Commons");
});
