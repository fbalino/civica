import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { BandArt } from "@/components/charts/power/band";
import { readChamber } from "@/components/charts/power/chamber";
import { seatFigure } from "@/components/charts/power/seat-figure";
import { CountryBand } from "@/components/country/CountryBand";
import type { LegislatureData } from "@/lib/factbook/legislature";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";
import { contrast, readColor, readTokens } from "@/lib/charts/palette-audit";
import { chambersOfLegislature } from "./chambers";
import { chambersOf } from "./factbook-government";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { headerArt } from "./header-art";

/** All 253 places as they were recorded on December 25, 2026. The file holds the Factbook's government section, and no record of seats. */
const PLACES: Record<string, { government: Record<string, unknown> | null }> = JSON.parse(gunzipSync(readFileSync(new URL("./__fixtures__/places-2026-12-25.json.gz", import.meta.url))).toString("utf8"));

const seatsIn = (art: BandArt) => (art?.kind === "seats" ? art.blocs.reduce((sum, { seats }) => sum + seats, 0) : 0);
/** Every dot the band draws is one `h1` in a path. */
const drawn = (art: BandArt, name = "Ardenia") => {
  const html = renderToStaticMarkup(createElement(CountryBand, { name, breadcrumbs: [], art }));
  return { html, dots: [...html.matchAll(/ d="([^"]*)"/g)].reduce((sum, [, d]) => sum + d.split("h1").length - 1, 0) };
};

test("every one of the 253 places has a header, with a dot for each seat the Factbook counts", () => {
  const entries = Object.entries(PLACES);
  assert.equal(entries.length, 253);
  const codes = new Map(directory.rows.map(({ slug, iso3 }) => [slug, iso3]));
  const pictures = { seats: 0, outline: 0, plain: 0 };
  for (const [slug, { government }] of entries) {
    const factbook = chambersOf(government);
    const counted = factbook.find(({ slot }) => slot !== "upper")?.seats ?? 0;
    const { art, note } = headerArt({ legislature: null, factbook, iso3: codes.get(slug) ?? null });
    pictures[art?.kind ?? "plain"] += 1;
    assert.equal(art?.kind === "seats", counted > 0, slug);
    const { html, dots } = drawn(art, slug);
    assert.match(html, /<h1\b/, slug);
    assert.equal(seatsIn(art), counted, slug);
    assert.equal(dots, counted, slug);
    assert.equal(note === null, counted === 0, slug);
    if (art?.kind === "seats") assert.ok(art.blocs.every(({ color }) => !color), `${slug}: no party is on record, so no color`);
  }
  // From the Factbook alone; a record of seats only turns outlines and plain bands into seats.
  assert.deepEqual(pictures, { seats: 221, outline: 9, plain: 23 });
});

test("without a number of seats the country's outline stands, and without a shape nothing", () => {
  const empty = { legislature: null, factbook: [] };
  assert.deepEqual(headerArt({ ...empty, iso3: "URY" }).art, { kind: "outline", iso3: "URY" });
  assert.match(drawn(headerArt({ ...empty, iso3: "URY" }).art).html, /country-outline/);
  // The map only places Vatican City, and does not know Greenland.
  for (const iso3 of ["VAT", "GRL", null]) assert.deepEqual(headerArt({ ...empty, iso3 }), { art: null, note: null });
});

const party = (name: string, seats: number, color = "var(--party-1)") => ({ id: name, name, seats, color });
const lower = (over: Partial<LegislatureChamber>): LegislatureChamber => ({
  id: "lower", slot: "lower", name: "Assembly", total: 99, parties: [], withheldReason: null, governingPartyIds: [],
  source: { id: "ipu_parline", url: null, retrievedAt: "2026-06-03T00:00:00.000Z" }, ...over,
});
const art = (over: Partial<LegislatureChamber>, upper: LegislatureData["upper"] = null) => headerArt({ legislature: { lower: lower(over), upper }, factbook: [], iso3: "URY" });
const blocsOf = (result: ReturnType<typeof headerArt>) => (result.art?.kind === "seats" ? result.art.blocs : []);

test("the dots are the chamber's seats in the colors its section draws them in", () => {
  const parties = [party("Green", 48, "#005b96"), party("Union", 29, "#ffed00"), ...Array.from({ length: 9 }, (_, i) => party(`Small ${i}`, 9 - i > 2 ? 2 : 1))];
  const upper = lower({ id: "upper", slot: "upper", name: "Senate", total: 31, parties: [party("Union", 16, "#ffed00"), party("Green", 15, "#005b96")] });
  const header = art({ parties }, upper);
  const chambers = chambersOfLegislature({ lower: lower({ parties }), upper });
  const { readings, colorOf } = seatFigure(chambers);
  const section = readings[0].blocs.map((bloc) => ({ seats: bloc.seats, color: colorOf(bloc, readings[0]) }));
  assert.deepEqual(blocsOf(header).slice(0, section.length), section);
  assert.equal(seatsIn(header.art), 99);
  assert.equal(drawn(header.art).dots, 99);
  assert.equal(header.note?.words, "Assembly: 99 seats, one dot each");
  // The record has a date of reading; the Sources list states it, so this line does not.
  assert.equal(header.note?.source, "IPU Parline");
});

test("seats that are vacant, unknown or withheld are gray, and then the arc is shown whole", () => {
  const unknown = art({ parties: [party("Green", 40)], vacant: { seats: 4, words: "4 vacant", majority: null } });
  assert.deepEqual(blocsOf(unknown).map(({ seats, color }) => [seats, Boolean(color)]), [[40, true], [55, false], [4, false]]);
  assert.equal(unknown.art?.kind === "seats" && unknown.art.whole, true);
  // A few empty seats leave the arc as large as any other.
  const nearly = art({ parties: [party("Green", 95)] });
  assert.equal(nearly.art?.kind === "seats" && nearly.art.whole, undefined);

  const withheld = art({ withheldReason: "The source lists members, not seats by party." });
  assert.deepEqual(blocsOf(withheld), [{ seats: 99, color: undefined }]);
  assert.equal(withheld.art?.kind === "seats" && withheld.art.whole, undefined);
  assert.deepEqual(blocsOf(art({})), [{ seats: 99, color: undefined }]);
});

test("a few seats are shown from end to end, so that every one can be counted", () => {
  const whole = (seats: number) => {
    const header = headerArt({ legislature: null, factbook: [{ slot: "only", name: "Commission", seats }] as never, iso3: null });
    return header.art?.kind === "seats" && header.art.whole === true;
  };
  assert.deepEqual([7, 12, 13, 99].map(whole), [true, true, false, false]);
});

test("a vote for a part of a chamber colors that part and nothing more", () => {
  const won = art({ total: 257, last: { votedOn: "2025-10-26", covers: "part", newer: null, seats: 127, parties: [party("Green", 64), party("Union", 63, "#ffed00")], source: { id: "ipu_parline", url: null, retrievedAt: null } } });
  assert.equal(seatsIn(won.art), 257);
  assert.equal(blocsOf(won).filter(({ color }) => color).reduce((sum, { seats }) => sum + seats, 0), 127);
  assert.equal(won.art?.kind === "seats" && won.art.whole, true);
  assert.match(won.note!.words, /257 seats, one dot each\. In color, the seats voted on in October 2025$/);
});

test("a vote that filled more seats than the chamber is recorded with draws every one, as the section does", () => {
  const over = art({ total: 99, last: { votedOn: "2025-10-26", covers: "whole", newer: null, seats: 101, parties: [party("Green", 101)], source: null } });
  assert.equal(seatsIn(over.art), readChamber(chambersOfLegislature({ lower: lower({ total: 99, last: { votedOn: "2025-10-26", covers: "whole", newer: null, seats: 101, parties: [party("Green", 101)], source: null } }), upper: null })[0]).total);
});

test("where the section can only give the Factbook's figures, the dots are those", () => {
  const factbook = [{ slot: "only" as const, name: "National People's Congress", seats: 2977 }] as never;
  const header = headerArt({ legislature: { lower: lower({ total: 3000, source: null }), upper: null }, factbook, iso3: "CHN" });
  assert.equal(seatsIn(header.art), 2977);
  assert.deepEqual(header.note, { words: "National People's Congress: 2,977 seats, one dot each", source: "CIA World Factbook, January 2026" });
  // One chamber with parties is enough for the section to draw the record of both.
  const drawnUpper = lower({ id: "upper", slot: "upper", name: "Senate", total: 10, parties: [party("Green", 10)] });
  assert.equal(seatsIn(headerArt({ legislature: { lower: lower({ total: 3000 }), upper: drawnUpper }, factbook, iso3: "CHN" }).art), 3000);
});

test("a chamber on record without a size gives way to the Factbook's count", () => {
  const factbook = [{ slot: "only" as const, name: "Council", seats: 30 }] as never;
  const header = headerArt({ legislature: { lower: lower({ total: 0, parties: [party("Green", 3)] }), upper: null }, factbook, iso3: "URY" });
  assert.equal(seatsIn(header.art), 30);
  assert.equal(header.note?.source, "CIA World Factbook, January 2026");
});

test("the name stands 3:1 off whatever is behind it, whatever a party's color", () => {
  const tokens = readFileSync("src/app/styles/tokens.css", "utf8");
  const dim = Number(/--band-dim:\s*([\d.]+)/.exec(tokens)![1]);
  const sheet = readFileSync("src/components/country/country-band.css", "utf8");
  assert.match(sheet, /::before \{[^}]*background: var\(--band-ground\);\s*opacity: var\(--band-dim\);/, "the name is dimmed by the token");
  // The dimming thins only outside the name's box: it reaches one fade past it
  // above and to the right, and is whole again by the time it gets there.
  const dimming = /::before \{[^}]*background: var\(--band-ground\)[^}]*\}/.exec(sheet)![0];
  assert.match(dimming, /inset: calc\(-1 \* var\(--band-fade\)\) calc\(-1 \* var\(--band-fade\)\) /);
  assert.equal(dimming.match(/linear-gradient\(to (?:left|bottom), transparent,.*?, black var\(--band-fade\)\)/g)?.length, 2);
  assert.match(dimming, /mask-composite: intersect;/);

  const colors = readTokens([tokens], "light");
  const [ink, ground] = ["--band-ink", "--band-ground"].map((name) => readColor(colors, name));
  const encode = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
  const decode = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  // Browsers mix in sRGB: the dimming is the ground laid over the dot at `dim`.
  const behind = (dot: number[]) => dot.map((c, i) => decode(encode(c) * (1 - dim) + encode(ground[i]) * dim)) as [number, number, number];
  // No color is lighter than white, so white is the worst a party can be.
  assert.ok(contrast(ink, behind([1, 1, 1])) >= 3, `white: ${contrast(ink, behind([1, 1, 1])).toFixed(2)}`);
  for (const yellow of [[1, 0.84, 0], [1, 1, 0.6]]) assert.ok(contrast(ink, behind(yellow)) >= 3);
});
