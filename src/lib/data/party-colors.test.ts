import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import PARTY_COLOR_REGISTRY from "./party-color-registry.json";
import { resolvePartyColor, UNASSIGNED_PARTY_COLORS } from "./party-colors";

const color = (
  partyName: string | null,
  countryIso2: string | null,
  recordedColor: string | null = null,
  index = 0,
) => resolvePartyColor({ recordedColor, partyName, countryIso2, index });

test("a colour recorded on the party's own row wins", () => {
  const recorded = PARTY_COLOR_REGISTRY.namedColors.pink;
  assert.equal(color("Rassemblement National", "FR", recorded), recorded);
  assert.equal(
    color("Any Party", "FR", "Teal"),
    PARTY_COLOR_REGISTRY.namedColors.teal,
  );
});

test("registered hues need the exact party in its own country", () => {
  const { US, DE, MX, JP, CA } = PARTY_COLOR_REGISTRY.partiesByCountry;
  assert.equal(color("Democratic Party", "US"), US["democratic party"]);
  assert.equal(color("Social Democratic Party (SPD)", "DE"), DE.spd);
  assert.equal(
    color("National Regeneration Movement (MORENA)", "MX"),
    MX.morena,
  );
  assert.equal(
    color("Liberal Democratic Party (LDP)", "JP"),
    JP["liberal democratic party"],
  );
  assert.equal(color("Liberal Party", "CA"), CA["liberal party of canada"]);
});

test("similar names never borrow another party's hue", () => {
  const borrowed: Array<[string, string]> = [
    // These all resolved to the US Democrats' blue by substring match.
    ["Democratic Party for the People", "JP"],
    ["Social Democratic Party", "RO"],
    // Same words, different country.
    ["Labour Party (PT)", "MX"],
    ["Labour Party", "MT"],
    ["Democratic Party", "RS"],
    ["National Party", "NZ"],
  ];
  for (const [name, country] of borrowed) {
    assert.ok(
      UNASSIGNED_PARTY_COLORS.includes(color(name, country)),
      `${name} (${country}) must take a slot, not a brand colour`,
    );
  }
  assert.ok(UNASSIGNED_PARTY_COLORS.includes(color("Labour Party", null)));
  assert.ok(UNASSIGNED_PARTY_COLORS.includes(color(null, "GB")));
});

test("slots vary by position and exist as theme tokens", () => {
  assert.notEqual(color("A", "FR", null, 0), color("B", "FR", null, 1));
  const css = readFileSync("src/app/styles/tokens.css", "utf8");
  for (const token of UNASSIGNED_PARTY_COLORS) {
    assert.ok(css.includes(`${token.slice(4, -1)}: `), token);
  }
});
