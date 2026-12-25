/**
 * EXP-017 — navigation and hero asset transfer budget.
 *
 * The Explore menu is a plain text dropdown (owner decision 2026-08-17): no
 * navigation artwork may be requested on any surface, open or closed. The
 * hero checks prove a page downloads only the active theme's painting, at a
 * bounded size. Country mastheads need the fixture database and are not here.
 */
import type { Page, Response } from "@playwright/test";

import { pageHeroArt } from "../src/lib/data/page-hero-art";
import { expect, test, THEMES, type Theme } from "./harness/fixtures";

const NAVIGATION_ART_PREFIX = "/engravings/navigation/explore-";
const HERO_ART_PREFIX = "/hero-art/";
/** The largest page painting is about 370 KB; one file may not exceed this. */
const MAX_HERO_ART_BYTES = 400_000;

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

function isPagePainting({ path }: { path: string }): boolean {
  return path.startsWith(HERO_ART_PREFIX);
}

function navigationArtPaths(responses: readonly Response[]): string[] {
  return responses
    .filter((response) => response.request().resourceType() === "image")
    .map((response) => localPath(response.url()))
    .filter((path) => path.startsWith(NAVIGATION_ART_PREFIX));
}

async function openExploreMenu(page: Page) {
  const trigger = page.getByRole("button", { name: "Explore", exact: true });
  await trigger.click();
  await expect(page.locator('.explore-menu a[href="/country"]')).toBeVisible();
}

test.describe("EXP-017 — navigation and hero asset budget", () => {
  test("the desktop Explore dropdown loads no navigation artwork, closed or open", async ({
    page,
  }) => {
    const responses: Response[] = [];
    page.on("response", (response) => responses.push(response));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/about", { waitUntil: "networkidle" });

    expect(navigationArtPaths(responses)).toEqual([]);

    await openExploreMenu(page);
    await page.waitForTimeout(250);
    expect(navigationArtPaths(responses)).toEqual([]);
  });

  for (const theme of THEMES) {
    for (const { route, hero } of [
      { route: "/", hero: pageHeroArt("home") },
      { route: "/about", hero: pageHeroArt("about") },
    ]) {
      test(`${route} in ${theme} mode downloads only ${theme} paintings`, async ({ page }) => {
        const downloads = (await artworkDownloads(page, route, theme)).filter(isPagePainting);
        const paths = downloads.map(({ path }) => path);

        expect(paths).toContain(theme === "dark" ? hero.darkSrc : hero.src);
        expect(paths.filter((path) => path.endsWith("-dark.webp") !== (theme === "dark"))).toEqual(
          [],
        );
        expect(downloads.filter(({ bytes }) => bytes > MAX_HERO_ART_BYTES)).toEqual([]);
      });
    }
  }

  test("an article downloads its own cover and no page paintings", async ({ page }) => {
    const slug = "governing-the-very-small";
    const downloads = await artworkDownloads(page, `/blog/${slug}`, "light");

    expect(downloads.map(({ path }) => path)).toContain(`/blog/${slug}/cover.webp`);
    expect(downloads.filter(isPagePainting)).toEqual([]);
  });

  test("the open mobile menu loads no navigation artwork", async ({ page }) => {
    const responses: Response[] = [];
    page.on("response", (response) => responses.push(response));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/about", { waitUntil: "networkidle" });
    expect(navigationArtPaths(responses)).toEqual([]);

    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.locator(".mobile-menu")).toBeVisible();
    await page.waitForTimeout(250);
    expect(navigationArtPaths(responses)).toEqual([]);
  });
});
