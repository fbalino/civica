import "@/components/charts/ignore-css";
import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";

import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { Chamber } from "@/components/charts/power/chamber";
import { legislatureSection } from "@/app/(reader)/country/[slug]/_sections/legislature";
import { chambersOf } from "./factbook-government";
import { PARLIAMENT_PHOTOS } from "./parliament-photos";

const PLACES: Record<string, { government: Record<string, unknown> | null }> = JSON.parse(gunzipSync(readFileSync(new URL("./__fixtures__/places-2026-12-25.json.gz", import.meta.url))).toString("utf8"));

/** The Legislature section of a place, with or without seats by party. */
const drawn = (slug: string, chambers: readonly Chamber[] = []) =>
  renderToStaticMarkup(
    createElement(Fragment, null, legislatureSection({ name: slug, slug, hasBills: false, chambers, governing: [], seatSources: [], seatPages: [], sizes: [], sizesBy: () => "", partyList: null, factbook: chambersOf(PLACES[slug].government), held: [], facts: null }, (...keys) => keys.map((key) => ({ kind: "calculation", id: `note-${key}`, mark: "a", name: key })))),
  );
const hasFactbookChambers = (slug: string) => chambersOf(PLACES[slug].government).length > 0;

test("the photograph stands in the section, credited, and nowhere else", () => {
  for (const slug of Object.keys(PLACES)) {
    const photo = PARLIAMENT_PHOTOS.find((candidate) => candidate.slug === slug);
    const html = drawn(slug);
    if (!photo || !hasFactbookChambers(slug)) {
      assert.doesNotMatch(html, /<figure|<img|\/parliament\//, slug);
      continue;
    }
    assert.match(html, new RegExp(`src="/parliament/${slug}-1280\\.webp" width="1280" height="\\d+"`), slug);
    assert.match(html, /loading="lazy"/, slug);
    assert.ok(html.includes("on Wikimedia Commons"), slug);
  }
});

test("it stands under the seat chart too", () => {
  const html = drawn("uruguay", [{ id: "a", name: "Assembly", total: 10, parties: [{ id: "p", name: "Party A", seats: 6 }, { id: "q", name: "Party B", seats: 4 }] }]);
  assert.match(html, /<svg[\s\S]*src="\/parliament\/uruguay-1280\.webp"/);
});

test("a picture that is not where the whole parliament meets today says so", () => {
  for (const [slug, words] of [["czechia", "Seat of the Senate only."], ["italy", "Seat of the Senate only."], ["madagascar", "Seat of the Senate only."], ["netherlands", "Temporary seat"], ["tonga", "Temporary seat"], ["canada", "West Block"], ["croatia", "sits elsewhere"], ["south-africa", "Nieuwmeester Dome"], ["kuwait", "dissolved in May 2024"]]) {
    assert.ok(PARLIAMENT_PHOTOS.find((photo) => photo.slug === slug)?.note?.includes(words), slug);
  }
});
