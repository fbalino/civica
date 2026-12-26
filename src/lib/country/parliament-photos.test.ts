import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { parliamentPhoto, type ParliamentPhoto } from "./parliament-photos";
import { checkPhotographs } from "./parliament-photos-check";

const bytes = new TextEncoder().encode("a picture");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const good: ParliamentPhoto = {
  slug: "uruguay", building: "B", city: "C", alt: "A", file: "File:A.jpg", page: "https://commons.wikimedia.org/wiki/File:A.jpg", author: "N",
  licence: "CC BY-SA 3.0 de", licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/de/deed.en", original: { width: 3, height: 2 }, cropped: false,
  served: { large: { width: 1280, height: 853, sha256 }, small: { width: 640, height: 427, sha256 } },
};
const paths = ["/parliament/uruguay-1280.webp", "/parliament/uruguay-640.webp"];
const check = (change: Partial<ParliamentPhoto>, { read = () => bytes, served = paths }: { read?: (path: string) => Uint8Array | null; served?: string[] } = {}) =>
  checkPhotographs([{ ...good, ...change }], { slugs: new Set(["uruguay"]), read, served });

test("a complete record passes", () => assert.deepEqual(check({}), []));

test("a missing author, licence, licence link or page fails", () => {
  for (const change of [{ author: "" }, { licence: "" }, { licenceUrl: undefined }, { page: "" }]) assert.notDeepEqual(check(change), [], JSON.stringify(change));
});

test("only public domain, CC0, CC BY and CC BY-SA pass", () => {
  for (const licence of ["CC BY 2.0", "CC BY-SA 4.0", "CC0"]) assert.deepEqual(check({ licence }), [], licence);
  assert.deepEqual(check({ licence: "Public domain", licenceUrl: undefined }), []);
  for (const licence of ["CC BY-NC 4.0", "CC BY-NC-SA 3.0", "CC BY-ND 4.0", "GFDL", "All rights reserved"]) assert.notDeepEqual(check({ licence }), [], licence);
});

test("a missing, changed or unrecorded file and an unknown place fail", () => {
  assert.match(check({}, { read: () => null }).join(), /is missing/);
  assert.match(check({}, { read: () => new TextEncoder().encode("another") }).join(), /not the file on record/);
  assert.match(check({}, { served: [...paths, "/parliament/x-640.webp"] }).join(), /without a record/);
  assert.match(check({ slug: "atlantis" }).join(), /not a place the site knows/);
});

test("a place without a photograph has none", () => {
  assert.equal(parliamentPhoto("pakistan"), null);
  assert.equal(parliamentPhoto("uzbekistan")?.city, "Tashkent");
  assert.equal(parliamentPhoto("uruguay")?.city, "Montevideo");
});
