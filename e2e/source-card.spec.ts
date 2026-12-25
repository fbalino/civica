import type { Page } from "@playwright/test";

import { auditAccessibility, formatA11yViolations } from "./harness/accessibility";
import { partPath } from "./harness/design-system";
import { expect, test } from "./harness/fixtures";
import { whenFigureAnswers } from "./harness/source-card";

/**
 * A figure and its source card, on the invented country of /design-system and
 * once on a real country page. What the card says is covered by unit tests;
 * this is how it opens, closes, and holds the focus.
 */
const NAME = "Population: 4,184,688, sources differ";
const figure = (page: Page) => page.getByRole("link", { name: NAME });
const card = (page: Page) => page.getByRole("dialog", { name: "Population" });

async function open(page: Page) {
  await page.goto(partPath("SourceCard"));
  await whenFigureAnswers(figure(page));
  await figure(page).scrollIntoViewIfNeeded();
}

/** What the audit finds in the open card. The page behind it has specs of its own. */
async function problemsIn(page: Page, surface: "source-card" | "sheet") {
  const { violations } = await auditAccessibility(page);
  return formatA11yViolations(violations)
    .split("\n")
    .filter((line) => line.includes(surface));
}

test("a resting pointer opens the card, may enter it, and closes it by leaving", async ({ page }) => {
  await open(page);
  const box = (await figure(page).boundingBox())!;
  await page.mouse.move(box.x - 80, box.y + 4);
  await page.mouse.move(box.x + 12, box.y + 8, { steps: 4 });
  await expect(card(page)).toBeVisible();
  const inside = (await card(page).boundingBox())!;
  await page.mouse.move(inside.x + 60, inside.y + 60, { steps: 10 });
  await page.waitForTimeout(400);
  await expect(card(page)).toBeVisible();
  await page.mouse.move(2, 2, { steps: 4 });
  await expect(card(page)).toHaveCount(0);
});

test("a press keeps the card, and a press elsewhere closes it", async ({ page }) => {
  await open(page);
  await figure(page).click();
  await page.mouse.move(2, 2, { steps: 4 });
  await page.waitForTimeout(400);
  await expect(card(page)).toBeVisible();
  await expect(figure(page)).toHaveAttribute("aria-expanded", "true");
  await page.mouse.click(2, 300);
  await expect(card(page)).toHaveCount(0);
});

test("the keyboard opens the card, enters it, and comes back to the figure", async ({ page }) => {
  await open(page);
  await figure(page).focus();
  await page.keyboard.press("Enter");
  await expect(card(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(card(page).locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(figure(page)).toBeFocused();
});

test("figures in a table are one tab stop, with arrow keys between them", async ({ page }) => {
  await open(page);
  const cells = page.locator("#SourceCard table .source-figure");
  await expect(cells).toHaveCount(4);
  await expect(page.locator('#SourceCard table .source-figure[tabindex="0"]')).toHaveCount(1);
  await cells.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(cells.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(cells.nth(3)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Life expectancy, Example Island" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(cells.nth(3)).toBeFocused();
});

test("every step opens inside the card, which stays in the window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 620 });
  await open(page);
  await figure(page).click();
  await card(page).getByText("Every step", { exact: true }).click();
  await expect(card(page).getByText("Which rule decided")).toBeVisible();
  expect(await problemsIn(page, "source-card")).toEqual([]);
  // The words the reader pressed stay where they were, or the card would seem to jump.
  await expect(card(page).getByText("Every step", { exact: true })).toBeInViewport();
  const box = (await card(page).boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(620);
});

test("sweeping over a figure asks the server for nothing", async ({ page }) => {
  const asked: string[] = [];
  await page.route(/\/api\/facts\/.*\/panel$/, async (route) => {
    asked.push(route.request().url());
    await route.continue();
  });
  await page.goto("/country/uruguay");
  await whenFigureAnswers(page.getByRole("link", { name: /^Population: / }).first());
  // A figure whose sources are not held yet.
  const box = (await page.getByRole("link", { name: /^GDP/ }).first().boundingBox())!;
  await page.mouse.move(box.x + 4, box.y - 60);
  await page.mouse.move(box.x + 4, box.y + 80, { steps: 12 });
  await page.waitForTimeout(700);
  expect(asked.filter((url) => url.includes("gdp"))).toEqual([]);
});

test("a phone gets a sheet with the same words and targets a finger can hit", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await open(page);
  await figure(page).tap();
  const sheet = page.locator("dialog.sheet[open]");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("The newest measurement.");
  expect(await problemsIn(page, "sheet")).toEqual([]);
  for (const link of await sheet.locator(".source-card__records a").all()) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.getByRole("button", { name: "Close" }).tap();
  await expect(sheet).toHaveCount(0);
  await context.close();
});

test("a failed request keeps the figure and can be tried again", async ({ page }) => {
  let failing = true;
  let answered = 0;
  await page.route(/\/api\/facts\/.*\/panel$/, async (route) => {
    if (failing) return route.fulfill({ status: 503, body: "{}" });
    answered += 1;
    return route.continue();
  });
  await page.goto("/country/uruguay");
  const population = page.getByRole("link", { name: /^Population: / }).first();
  await whenFigureAnswers(population);
  await population.click();
  const dialog = page.getByRole("dialog", { name: "Population" });
  await expect(dialog.getByRole("alert")).toContainText("could not be loaded");
  failing = false;
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog.getByText("World Bank").first()).toBeVisible();
  // The answer is kept: opening the card again needs no request.
  await page.keyboard.press("Escape");
  await population.click();
  await expect(dialog.getByText("World Bank").first()).toBeVisible();
  expect(answered).toBe(1);
});
