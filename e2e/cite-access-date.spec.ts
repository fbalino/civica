/**
 * The "Retrieved" date in a citation is the day the reader opens it, not the
 * day the cached page was built, even when they open it before the page's
 * JavaScript has loaded.
 */
import { test, expect } from "./harness/fixtures";

const READER_DAY = new Date("2030-01-15T15:00:00Z");

for (const early of [false, true]) {
  test(`a citation opened ${early ? "before" : "after"} the page is ready shows the reader's day`, async ({
    page,
    errors,
  }) => {
    await page.clock.install({ time: READER_DAY });
    let release = () => {};
    if (early) {
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route("**/_next/static/**/*.js*", async (route) => {
        await held;
        await route.continue();
      });
    }
    await page.goto("/methodology", { waitUntil: early ? "commit" : "load" });
    const cite = page.locator("details.cite-accordion").first();
    await cite.locator("summary").click();
    if (early) {
      await expect(cite.locator(".cite-text")).not.toContainText("January 15, 2030");
      release();
    }
    await expect(cite.locator(".cite-text")).toContainText("January 15, 2030");
    expect(errors.pageErrors).toEqual([]);
  });
}
