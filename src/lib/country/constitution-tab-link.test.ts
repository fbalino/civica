import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { COUNTRY_SECTIONS } from "./sections";

test("the Constitution tab's way to a country's government leads to the Government section of the first tab", () => {
  const page = readFileSync("src/app/(reader)/country/[slug]/constitution/page.tsx", "utf8");
  const government = COUNTRY_SECTIONS.find(({ label }) => label === "Government")?.id;
  assert.match(page, new RegExp(`href=\\{\`/country/\\$\\{slug\\}#${government}\`\\}>\\s*See its government and institutions`));
});
