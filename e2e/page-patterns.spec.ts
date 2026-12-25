import type { Page } from "@playwright/test";

import { partPath } from "./harness/design-system";
import { expect, measureHorizontalOverflow, test, waitForReactHydration } from "./harness/fixtures";

/**
 * The almanac, its thumb index, the state tiles, and the directory in the
 * browser. The rules behind them are unit tested; this uses the live examples
 * on /design-system, so it needs no database.
 */
const index = (page: Page) => page.getByRole("navigation", { name: "Almanac subjects" });
const strip = (page: Page) => page.locator(".thumb-index__strip");
const finder = (page: Page) => page.getByRole("searchbox", { name: "Find a fact" });
const tiles = (page: Page) => page.locator(".state-tiles");

async function open(page: Page, hash: string) {
  await page.goto(`/design-system/almanac#${hash}`, { waitUntil: "load" });
  await waitForReactHydration(finder(page));
}

test("the thumb index opens at rest, follows the reader, and works from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "economy");
  await expect(index(page).locator("a[aria-current]").first()).toContainText("Economy");

  const box = (await strip(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
  await expect(index(page)).toHaveAttribute("data-open", "");
  await page.mouse.move(400, 300);
  await expect(index(page)).not.toHaveAttribute("data-open", "");

  // The finder is at the top, so the one stop of the index is its first subject
  // once the page has scrolled there.
  await finder(page).focus();
  await expect(index(page).locator("a[aria-current]").first()).toContainText("Geography");
  await page.keyboard.press("Tab");
  await expect(index(page)).toHaveAttribute("data-open", "");
  const stop = page.locator(":focus");
  await expect(stop).toContainText("Geography");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(stop).toContainText("Government");
  await page.keyboard.press("Enter");
  await expect(stop).toHaveText("Government");
  await expect(page).toHaveURL(/#government$/);
  await expect(stop).toBeInViewport();
});

test("dragging along the index scrubs through the page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "geography");
  const box = (await strip(page).boundingBox())!;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height * 0.95, { steps: 8 });
  await expect(page.locator(".thumb-index__scrub")).toHaveText(/^Environment/);
  await page.mouse.up();
  await expect(index(page).locator("a[aria-current]").first()).toContainText("Environment");
});

test("a search goes to the fact of that name and opens what hides it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "geography");
  await finder(page).fill("subordinate");
  await expect(page.getByRole("status").filter({ hasText: "in 1 subject" })).toContainText("1 fact");
  await finder(page).press("Enter");
  const found = page.locator('[data-hit="now"]');
  await expect(found).toContainText("Courts of Appeal");
  await expect(found).toBeInViewport();
  await finder(page).press("Escape");
  await expect(page.locator("[data-hit]")).toHaveCount(0);
});

test("a link into a folded theme opens it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "government--judicial-branch");
  await expect(page.locator('[id="government--judicial-branch"]')).toBeInViewport();
});

test("a phone opens each subject on its main figures and lists the subjects in a sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "geography");
  const terrain = page.locator('[id="geography--terrain"]');
  await expect(terrain).toBeHidden();
  await page.locator('[id="geography"]').getByRole("button", { name: /^Show all \d+ facts/ }).click();
  await expect(terrain).toBeVisible();
  await page.getByRole("button", { name: /^Subject:/ }).click();
  const sheet = page.getByRole("dialog", { name: "Subjects" });
  await sheet.getByRole("link", { name: /^Economy/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Economy", exact: true })).toBeInViewport();
  expect((await measureHorizontalOverflow(page)).overflow).toBeLessThanOrEqual(1);
});

test("state tiles keep every state in every arrangement, and arrows move between them", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(partPath("StateTiles"), { waitUntil: "load" });
  await waitForReactHydration(tiles(page).getByRole("link").first());
  const links = tiles(page).locator("a.state-tile");
  const names = async () => (await links.allTextContents()).sort();
  const onTheMap = await names();
  expect(onTheMap).toHaveLength(194);
  await tiles(page).getByText("By class", { exact: true }).click();
  await expect(tiles(page)).toHaveAttribute("data-view", "class");
  expect(await names()).toEqual(onTheMap);
  await tiles(page).getByText("Map", { exact: true }).click();
  await tiles(page).locator('[data-state="FRA"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(":focus")).toHaveAttribute("data-state", "BEL");
});

test("on a phone the tiles keep a tab stop on whatever they show", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(partPath("StateTiles"), { waitUntil: "load" });
  await waitForReactHydration(tiles(page).getByRole("link").first());
  const stop = tiles(page).locator("a.state-tile:not([tabindex='-1'])");
  for (const choice of ["Europe", "Oceania", "By class", "A to Z", "Map"]) {
    await tiles(page).locator("label", { hasText: choice }).click();
    await expect(stop).toHaveCount(1);
    await expect(stop, choice).toBeVisible();
  }
});

test("without scripts the almanac is whole and its index is a list of links", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(partPath("Almanac"));
  await expect(index(page).getByRole("link", { name: /^Government/ })).toBeVisible();
  await expect(page.getByText("Courts of Appeal; District Courts")).toBeVisible();
  await expect(finder(page)).toBeHidden();
  await page.goto(partPath("StateTiles"));
  await expect(tiles(page).getByRole("link", { name: /^Uruguay/ })).toBeAttached();
  // Every link is reached with Tab: arrow keys do nothing without scripts.
  await expect(tiles(page).locator("a[tabindex='-1']")).toHaveCount(0);
  await context.close();
});
