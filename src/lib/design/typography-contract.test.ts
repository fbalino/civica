import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { readTokenModel, TOKEN_STYLESHEET } from "./token-model";

const read = (path: string) => readFileSync(path, "utf8");
const fonts = read("src/app/styles/fonts.css");
const faces = [...fonts.matchAll(/@font-face\s*\{([^}]+)\}/g)].map((match) => match[1]);
const family = (face: string) => /font-family:\s*"([^"]+)"/.exec(face)?.[1];
const descriptor = (face: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(face)?.[1];

test("one self-hosted face serves the site, and the page asks for it first", () => {
  const hosted = faces.filter((face) => /url\(/.test(face));
  assert.deepEqual(hosted.map(family), ["Civica Grotesk"]);
  const url = /url\("([^"]+)"\)/.exec(hosted[0])![1];
  assert.equal(readFileSync(`public${url}`).subarray(0, 4).toString("ascii"), "wOF2");
  assert.ok(read("src/app/layout.tsx").includes(`href="${url}"`), "layout.tsx preloads the face");
  assert.match(read("public/fonts/civica-grotesk/OFL.txt"), /SIL Open Font License, Version 1\.1/);
  assert.deepEqual(readdirSync("public/fonts").sort(), ["README.md", "civica-grotesk"]);
});

test("the holding face covers every weight and keeps the line box, so nothing moves when the real one arrives", () => {
  const holding = faces.filter((face) => family(face) === "Civica Grotesk Fallback");
  assert.deepEqual(holding.map((face) => descriptor(face, "font-weight")), ["400 500", "600 700"]);
  // The face draws 1000 up and 350 down per 1000 units (its hhea table), at its own size-adjust.
  const percent = (value: string | undefined) => Number.parseFloat(value ?? "") / 100;
  const scale = percent(descriptor(faces.find((face) => family(face) === "Civica Grotesk")!, "size-adjust"));
  for (const face of holding) {
    const adjust = percent(descriptor(face, "size-adjust"));
    assert.ok(Math.abs(adjust * percent(descriptor(face, "ascent-override")) - scale) < 0.001);
    assert.ok(Math.abs(adjust * percent(descriptor(face, "descent-override")) - scale * 0.35) < 0.001);
  }
});

test("the stack names the real face, then the holding one, then the reader's own", () => {
  const { light } = readTokenModel(read(TOKEN_STYLESHEET));
  assert.match(light.get("--font")!, /^"Civica Grotesk", "Civica Grotesk Fallback", .*sans-serif$/);
  // The file covers 400 to 700, so a lighter weight would be drawn at 400.
  for (const [name, value] of light) if (name.startsWith("--weight-")) assert.ok(Number(value) >= 400 && Number(value) <= 700);
});

test("emphasis is slanted by the browser, and a weight is never faked", () => {
  assert.match(read("src/app/styles/base.css"), /font-synthesis:\s*style;/);
});

test("no page, component, or stylesheet names a retired typeface", () => {
  // "Inter-Parliamentary Union" and similar are names, so a hyphen after the
  // word is allowed. RankingsMatrix.tsx is an Index-protected file whose stale
  // comment waits for the next Index change-control record.
  const retired = /Source Serif|Fraunces|\bInter\b(?!-)|Newsreader|Archivo\b/;
  const offenders = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(?:tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file) && existsSync(`src/${file}`))
    .filter((file) => file !== "app/rankings/RankingsMatrix.tsx")
    .filter((file) => retired.test(read(`src/${file}`)));
  assert.deepEqual(offenders, []);
});
