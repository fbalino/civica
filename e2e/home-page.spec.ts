/** The home page and the directory: what a reader can do with the live records. */
import { expect, test, waitForReactHydration, needsRecords } from "./harness/fixtures";

test.beforeEach(() => {
  needsRecords();
});

test("the tiles move between a map, classes, and the alphabet, and by arrow keys", async ({ page, errors }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const views = page.getByRole("radiogroup", { name: /^Arrange the \d+ states$/ });
  await waitForReactHydration(views.getByRole("radio", { name: "Map" }));
  const tiles = page.locator(".state-tiles");
  await tiles.locator('[data-state="URY"]').focus();
  await page.keyboard.press("ArrowLeft");
  await expect(tiles.locator('[data-state="PRY"], [data-state="ARG"], [data-state="URY"]').and(page.locator(":focus"))).toHaveCount(1);
  await views.getByRole("radio", { name: "By class" }).check({ force: true });
  await expect(tiles.locator(".state-tiles__heading").first()).toHaveText("Liberal democracy");
  await views.getByRole("radio", { name: "A to Z" }).check({ force: true });
  await expect(tiles).toHaveAttribute("data-view", "a-z");
  await page.getByRole("radiogroup", { name: "Color the tiles by" }).getByRole("radio", { name: "Income, World Bank" }).check({ force: true });
  await expect(tiles.getByRole("button", { name: /High income/ })).toBeVisible();
  expect(errors.hardFailures()).toEqual([]);
});

test("every number on the page leads to its note", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const targets = await page.locator(".source-mark a, .source-line a").evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute("href")))]);
  expect(targets.length).toBeGreaterThan(3);
  for (const target of targets) await expect(page.locator(target!)).toHaveCount(1);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("a tile too small for its code is named before it is opened", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const tiles = page.locator(".state-tiles");
    await waitForReactHydration(page.getByRole("radiogroup", { name: /^Arrange the \d+ states$/ }).getByRole("radio", { name: "Map" }));
    await tiles.locator('[data-state="URY"]').tap();
    const asked = tiles.locator(".state-tiles__asked");
    await expect(asked).toContainText("Uruguay");
    await expect(page).toHaveURL(/\/$/);
    await expect(asked.getByRole("link", { name: "Open Uruguay" })).toHaveAttribute("href", "/country/uruguay");
    // A part of the world has room for the codes, and there a tile opens at once.
    await page.getByRole("radiogroup", { name: "Part of the world" }).getByRole("radio", { name: "Americas" }).check({ force: true });
    await expect(asked).toBeHidden();
    await tiles.locator('[data-state="URY"]').tap();
    await expect(page).toHaveURL(/\/country\/uruguay$/, { timeout: 30_000 });
  });

  test("the countries and the six places start folded, the sources wait, and a mark opens them", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const briefs = page.locator(".briefs > li");
    const second = briefs.nth(1).getByRole("button");
    await waitForReactHydration(second);
    await expect(briefs.locator("dl:visible")).toHaveCount(0);
    await second.tap();
    await expect(briefs.nth(1).locator("dl")).toBeVisible();
    await expect(briefs.locator("dl:visible")).toHaveCount(1);

    const countries = page.locator("#holds").getByRole("link", { name: "Countries" });
    await expect(countries).toBeHidden();
    await page.getByRole("button", { name: "Six places to go from here" }).tap();
    await expect(countries).toBeVisible();

    const note = page.locator("#source-vdem");
    await expect(note).toBeHidden();
    await page.locator('.source-mark a[href="#source-vdem"]').first().tap();
    const sheet = page.locator("dialog.sheet[open]");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("link", { name: "See all sources" }).tap();
    await expect(note).toBeInViewport();
    await expect(note.getByRole("button", { name: "Back to where you were" })).toBeVisible();
  });

  test("nothing stays folded without a control when the window becomes wide", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForReactHydration(page.locator(".briefs > li").first().getByRole("button"));
    const folds = page.locator("details.disclosure--phone");
    await expect(folds.first()).not.toHaveAttribute("open", "");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator("details.disclosure--phone:not([open])")).toHaveCount(0);
    await expect(page.locator(".briefs dl:visible")).toHaveCount(await page.locator(".briefs > li").count());
    await expect(page.locator("#holds").getByRole("link", { name: "Countries" })).toBeVisible();
  });
});

test("the directory narrows by kind and region, and keeps both in the address", async ({ page }) => {
  await page.goto("/country?kind=areas&region=europe", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".factbook-almanac-title")).toHaveText(/^\d+ of \d+ places$/);
  await expect(page.getByRole("link", { name: /^Faroe Islands/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^France/ })).toHaveCount(0);
  await page.getByRole("radiogroup", { name: "Kind of place" }).getByRole("radio", { name: "Sovereign states" }).check({ force: true });
  await expect(page.getByRole("link", { name: /^France/ })).toBeVisible();
  await expect(page).toHaveURL(/kind=states/);
});

test.describe("on a phone without scripts", () => {
  test.use({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });

  test("every country and all six places stand open", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".briefs dl:visible")).toHaveCount(await page.locator(".briefs > li").count());
    await expect(page.locator("#holds").getByRole("link", { name: "Countries" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Six places to go from here" })).toBeHidden();
  });
});
