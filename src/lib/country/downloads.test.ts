import assert from "node:assert/strict";
import test from "node:test";

import { countryFiles } from "./downloads";

const names = (files: ReturnType<typeof countryFiles>) => files.map(({ name }) => name);
const series = (...sources: string[]) => sources.map((sourceId) => ({ sourceId, points: [{ year: 2024, value: 1 }] }));

test("a file is offered only when it would have rows", () => {
  assert.deepEqual(names(countryFiles({ slug: "germany", facts: 83, evidence: true, series: series("vdem", "worldbank_wgi"), officeholders: 20 })), ["Facts", "Governance evidence", "Indicator history", "Officeholders"]);
  // Taiwan: three series, none of which Civica may pass on, and no row in the evidence release.
  assert.deepEqual(names(countryFiles({ slug: "taiwan", facts: 58, evidence: false, series: series("vdem", "freedom_house", "transparency_intl"), officeholders: 43 })), ["Facts", "Officeholders"]);
  assert.deepEqual(names(countryFiles({ slug: "greenland", facts: 40, evidence: false, series: [], officeholders: 0 })), ["Facts"]);
  assert.deepEqual(names(countryFiles({ slug: "nowhere", facts: 0, evidence: false, series: [{ sourceId: "worldbank_wgi", points: [] }], officeholders: 0 })), []);
});
