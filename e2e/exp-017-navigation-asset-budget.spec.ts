/**
 * EXP-017: artwork transfer budget. The menus carry no pictures, and a page
 * with a plate downloads only the active theme's, at a bounded size. Country
 * mastheads need the fixture database and are not here.
 */
import type { Page, Response } from "@playwright/test";

import { expect, test, THEMES, type Theme } from "./harness/fixtures";
import { moreMenu, phoneMenu } from "./harness/navigation";

/** The largest engraving is about 370 KB; one file may not exceed this. */
const MAX_ART_BYTES = 400_000;
/** The largest country engraving today is 574 KB. */
const MAX_COUNTRY_ART_BYTES = 600_000;

/** The file a response serves, looking through the Next.js image optimizer. */
function localPath(url: string): string {
  const { pathname, searchParams } = new URL(url);
  return pathname === "/_next/image" ? (searchParams.get("url") ?? pathname) : pathname;
}

/** Loads a page in one theme and returns the artwork it downloaded, all of which is WebP. */
async function artworkDownloads(page: Page, route: string, theme: Theme) {
  const responses: Response[] = [];
  page.on("response", (response) => responses.push(response));
  await page.setViewportSize({ width: 1280, height: 900 });
  // Before the first request: `setTheme` needs a loaded page, which is too late.
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  const document = await page.goto(route, { waitUntil: "networkidle" });
  expect(document?.status(), route).toBe(200);

  const artwork = responses
    .map((response) => ({ response, path: localPath(response.url()) }))
    .filter(({ path }) => path.endsWith(".webp"));
  expect(artwork.filter(({ response }) => !response.ok()).map(({ path }) => path)).toEqual([]);

  return Promise.all(
    artwork.map(async ({ response, path }) => ({ path, bytes: (await response.body()).length })),
  );
}

test.describe("EXP-017: navigation and plate asset budget", () => {
  for (const { name, width, menu } of [
    { name: "More", width: 1280, menu: moreMenu },
    { name: "phone", width: 390, menu: phoneMenu },
  ]) {
    test(`opening the ${name} menu downloads no picture`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/about", { waitUntil: "networkidle" });
      const images: string[] = [];
      page.on("response", (response) => {
        if (response.request().resourceType() === "image") images.push(localPath(response.url()));
      });
      const { button, panel } = menu(page);
      await button.click();
      await expect(panel).toBeVisible();
      await page.waitForTimeout(250);
      expect(images).toEqual([]);
    });
  }

  test("the home page opens without a picture", async ({ page }) => {
    expect(await artworkDownloads(page, "/", "light")).toEqual([]);
  });

  for (const theme of THEMES) {
    for (const route of ["/about"]) {
      test(`${route} in ${theme} mode downloads only ${theme} artwork`, async ({ page }) => {
        const downloads = await artworkDownloads(page, route, theme);
        expect(downloads.length).toBeGreaterThan(0);
        expect(downloads.filter(({ path }) => path.endsWith("-dark.webp") !== (theme === "dark"))).toEqual([]);
        // The picture each page opens or closes with, and nothing over its cap. Country art needs the database and runs larger.
        const painting = `/hero-art/pages/home-governance-evidence${theme === "dark" ? "-dark" : ""}.webp`;
        expect(downloads.map(({ path }) => path)).toContain(painting);
        const cap = (path: string) => (path.startsWith("/hero-art/countries/") ? MAX_COUNTRY_ART_BYTES : MAX_ART_BYTES);
        expect(downloads.filter(({ path, bytes }) => bytes > cap(path))).toEqual([]);
      });
    }
  }

  test("an article downloads its own cover", async ({ page }) => {
    const slug = "governing-the-very-small";
    const paths = (await artworkDownloads(page, `/blog/${slug}`, "light")).map(({ path }) => path);
    expect(paths).toContain(`/blog/${slug}/cover.webp`);
    expect(paths.filter((path) => path.startsWith("/hero-art/pages/")), "no page's painting").toEqual([]);
  });
});
