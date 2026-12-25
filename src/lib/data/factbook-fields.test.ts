import assert from "node:assert/strict";
import test from "node:test";

import { factbookSectionFields, type FactbookField } from "./factbook-fields";

const text = (value: string) => ({ text: value });
const outline = (fields: FactbookField[]) =>
  fields.map((field) =>
    field.kind === "group"
      ? { [field.label]: field.children.map((child) => child.label) }
      : field.label,
  );

// Key order as Postgres returns this JSONB: by key length.
const government = {
  Capital: { name: text("Montevideo"), etymology: text("unclear") },
  Suffrage: text("18 years of age; universal and compulsory"),
  "Country name": { "local long form": text("Rep&uacute;blica Oriental del Uruguay") },
  Independence: text("25 August 1825"),
  "Legal system": text("civil law system"),
  "Government type": text("presidential republic"),
  "Executive branch": {
    "chief of state": text("President Yamand&uacute; ORSI Mart&iacute;nez"),
  },
  "Something new": text("kept"),
};

test("no single fact renders under a group it does not belong to", () => {
  assert.deepEqual(outline(factbookSectionFields("government", government)), [
    {
      "Key facts": [
        "Government type",
        "Legal system",
        "Suffrage",
        "Independence",
        "Something new",
      ],
    },
    { "Executive branch": ["chief of state"] },
    { Capital: ["name", "etymology"] },
    { "Country name": ["local long form"] },
  ]);
});

test("a section without groups needs no extra heading", () => {
  assert.deepEqual(
    outline(factbookSectionFields("space", { "Space agency": text("none") })),
    ["Space agency"],
  );
  assert.deepEqual(factbookSectionFields("space", null), []);
});

test("character references are decoded at every depth", () => {
  const values: string[] = [];
  const collect = (fields: FactbookField[]) => {
    for (const field of fields) {
      if (field.kind === "leaf") values.push(field.value);
      else collect(field.children);
    }
  };
  collect(factbookSectionFields("government", government));
  assert.ok(values.includes("President Yamandú ORSI Martínez"));
  assert.ok(values.includes("República Oriental del Uruguay"));
  assert.ok(values.every((value) => !/&[a-z]+;/i.test(value)));
});
