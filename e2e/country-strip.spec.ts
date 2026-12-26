import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

import { expect, test } from "./harness/fixtures";
import directory from "../src/lib/jurisdictions/directory.generated.json";

/**
 * The strip docked at the top of a country's pages, holding each of the
 * site's names in turn: no name breaks inside a word, and none pushes the
 * three pages off the strip. One page is loaded and only the name is changed.
 * Needs country records, for the strip to be there.
 */
const places: Record<string, unknown> = JSON.parse(gunzipSync(readFileSync("src/lib/country/__fixtures__/places-2026-12-25.json.gz")).toString("utf8"));
const names = directory.rows.filter(({ slug }) => slug in places).map(({ name }) => name);

/** A longer name may end in an ellipsis after its second line. */
const SHOWN_WHOLE = 32;

for (const path of ["/country/bangladesh", "/country/bangladesh/civica-data"]) {
  test(`every name fits the docked strip of ${path}`, async ({ page }) => {
    expect(names.length).toBeGreaterThan(250);
    expect((await page.goto(path))?.status()).toBe(200);
    const lead = page.locator(".section-nav__lead > span:last-child");
    await expect(lead).toHaveText("Bangladesh");

    for (const width of [320, 360, 390, 430, 480, 640, 768, 960, 1280, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const wrong = await lead.evaluate((span, { names, whole }) => {
        const strip = span.closest("nav")!;
        const found: string[] = [];
        for (const name of names) {
          span.textContent = name;
          const range = document.createRange();
          let at = 0;
          for (const word of name.split(" ")) {
            range.setStart(span.firstChild!, at);
            range.setEnd(span.firstChild!, (at += word.length));
            at += 1;
            const lines = new Set([...range.getClientRects()].filter((box) => box.width > 0.5).map((box) => Math.round(box.top)));
            // A hyphenated word may turn at its hyphen.
            if (lines.size > 1 && !word.includes("-")) found.push(`${name}: "${word}" breaks`);
          }
          if (name.length <= whole && (span.scrollHeight > span.clientHeight + 2 || span.scrollWidth > span.clientWidth + 1)) found.push(`${name}: cut`);
          for (const page of strip.querySelectorAll(".section-nav__pages li + li > a")) {
            range.selectNodeContents(page);
            const lines = new Set([...range.getClientRects()].filter((box) => box.width > 0.5).map((box) => Math.round(box.top)));
            if (lines.size > 2) found.push(`${name}: "${page.textContent}" takes ${lines.size} lines`);
          }
          const last = [...strip.querySelectorAll(".section-nav__pages a")].at(-1)!.getBoundingClientRect();
          const tools = strip.querySelector(".section-nav__tools")!.getBoundingClientRect();
          const shared = Math.abs(tools.top - last.top) < 5;
          if (last.right > (shared ? tools.left : document.documentElement.clientWidth) + 1) found.push(`${name}: the pages do not fit`);
        }
        span.textContent = "Bangladesh";
        return found;
      }, { names, whole: SHOWN_WHOLE });
      expect(wrong, `${width}px`).toEqual([]);
    }
  });
}
