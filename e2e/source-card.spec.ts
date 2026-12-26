import type { Page } from "@playwright/test";

import { auditAccessibility, formatA11yViolations } from "./harness/accessibility";
import { partPath } from "./harness/design-system";
import { expect, test } from "./harness/fixtures";
import { whenFigureAnswers } from "./harness/source-card";
import { SAMPLES } from "../src/app/design-system/registry/sample-sources";

/**
 * A figure and its source card, on the invented country of /design-system, so
 * that no database is needed. What the card says is covered by unit tests;
 * this is how it opens, closes, and holds the focus.
 */
const NAME = "Population: 4,184,688, sources differ";
/** The one example that fetches its records, as every figure on a real page does. */
const PANEL_REQUESTS = /\/api\/facts\/.*\/panel$/;
const onRequest = (page: Page) => page.getByRole("link", { name: "GDP on request: $108.5 billion" });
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
  // The words the reader pressed lead the card, with the first steps under them.
  await expect(card(page).locator(".source-steps > li").nth(1)).toBeInViewport({ ratio: 1 });
  await expect(card(page).getByText("Every step", { exact: true })).toBeInViewport();
  const box = (await card(page).boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(620);
});

test("the records are drawn as soon as they are there, and the name and the way out stay above the steps", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 620 });
  await page.route(PANEL_REQUESTS, (route) => route.fulfill({ json: SAMPLES.differ.panel }));
  await open(page);
  await onRequest(page).click();
  const dialog = page.getByRole("dialog", { name: "GDP on request" });
  await dialog.locator(".chart-dot").first().waitFor({ state: "attached" });
  const held = await dialog.locator(".chart-dot").evaluateAll((dots) => dots.filter((dot) => getComputedStyle(dot).opacity !== "1" || dot.getAnimations().length > 0).length);
  expect(held, "dots still on their way").toBe(0);
  await dialog.getByText("Every step", { exact: true }).click();
  await expect(dialog.locator(".source-steps > li").first()).toBeInViewport();
  /** What a reader sees, and a press reaches, in the middle of an element. */
  const onTop = (name: string) => dialog.locator(name).evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  expect(await onTop(".popover__title")).toBe(true);
  expect(await onTop('button[aria-label="Close"]')).toBe(true);
  expect(await onTop("summary")).toBe(true);
  await expect(dialog).not.toContainText(/CC-BY|US-PUBLIC|CC0-1/);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
});

test("sweeping over a figure asks the server for nothing", async ({ page }) => {
  const asked: string[] = [];
  await page.route(PANEL_REQUESTS, async (route) => {
    asked.push(route.request().url());
    await route.fulfill({ status: 503, body: "{}" });
  });
  await open(page);
  const box = (await onRequest(page).boundingBox())!;
  await page.mouse.move(box.x + 4, box.y - 60);
  await page.mouse.move(box.x + 4, box.y + 80, { steps: 12 });
  await page.waitForTimeout(700);
  expect(asked).toEqual([]);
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
  await page.route(PANEL_REQUESTS, async (route) => {
    if (failing) return route.fulfill({ status: 503, body: "{}" });
    answered += 1;
    return route.fulfill({ json: SAMPLES.forecast.panel });
  });
  await open(page);
  const gdp = onRequest(page);
  await gdp.click();
  const dialog = page.getByRole("dialog", { name: "GDP on request" });
  await expect(dialog.getByRole("alert")).toContainText("could not be loaded");
  failing = false;
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog.getByText("CIA World Factbook").first()).toBeVisible();
  // The answer is kept: opening the card again needs no request.
  await page.keyboard.press("Escape");
  await gdp.click();
  await expect(dialog.getByText("CIA World Factbook").first()).toBeVisible();
  expect(answered).toBe(1);
});

test("source marks open a card in place, keep 24px targets, and offer a way back from all sources", async ({ page }) => {
  await page.goto(partPath("SourceMark"));
  const marks = page.locator("#SourceMark .source-mark a");
  await expect(marks).toHaveCount(4);
  // Wait for SourceNoteCards hydration to enhance the marks.
  await expect(marks.first()).toHaveAttribute("aria-haspopup", "dialog");
  // Neighbouring marks ("1 2 a") each keep at least a 24px hit target without overlapping.
  const boxes = await page.locator("#SourceMark .source-mark").nth(1).locator("a").evaluateAll((links) =>
    links.map((link) => {
      const { left, right, width, height } = link.getBoundingClientRect();
      return { left, right, width, height };
    }),
  );
  expect(boxes.length).toBe(3);
  for (let i = 0; i < boxes.length; i += 1) {
    expect(boxes[i].width).toBeGreaterThanOrEqual(24);
    expect(boxes[i].height).toBeGreaterThanOrEqual(24);
    if (i > 0) expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right - 0.5);
  }

  // Clicking a publisher mark opens its card without moving the page.
  await marks.first().scrollIntoViewIfNeeded();
  const scrollBefore = await page.evaluate(() => Math.round(window.scrollY));
  await marks.first().click();
  const dialog = page.getByRole("dialog", { name: /World Bank/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/Edition of the third quarter of 2026/);
  await expect(dialog).toContainText(/Read October 2, 2026/);
  await expect(dialog.getByRole("link", { name: /CC BY 4\.0/ })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Publisher’s page" })).toHaveAttribute("href", "https://data.worldbank.org/");
  expect(Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - scrollBefore)).toBeLessThanOrEqual(2);

  // "See all sources" jumps to the full list and offers a way back.
  await dialog.getByRole("link", { name: "See all sources" }).click();
  await expect(dialog).toHaveCount(0);
  const back = page.getByRole("button", { name: "Back to where you were" });
  await expect(back).toBeVisible();
  await back.click();
  await expect(marks.first()).toBeFocused();

  // Keyboard opens a lettered calculation note too.
  const calc = marks.last();
  await calc.focus();
  await page.keyboard.press("Enter");
  const calcDialog = page.getByRole("dialog", { name: "Worked out by Civica" });
  await expect(calcDialog).toBeVisible();
  await expect(calcDialog).toContainText(/widest difference/);
  await page.keyboard.press("Escape");
  await expect(calcDialog).toHaveCount(0);
  await expect(calc).toBeFocused();
});

test("InfoNote opens a popover with scripts and works as a disclosure without scripts", async ({ page, browser, baseURL }) => {
  await page.goto(partPath("InfoNote"));
  const trigger = page.locator("#InfoNote").getByRole("button", { name: "About this chart" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "About this chart" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/publisher’s interval for 2024/);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  const noJs = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const staticPage = await noJs.newPage();
  await staticPage.goto(partPath("InfoNote"));
  const summary = staticPage.locator("#InfoNote details.info-note__static summary");
  await expect(summary).toBeVisible();
  await summary.click();
  await expect(staticPage.locator("#InfoNote details.info-note__static")).toContainText(/publisher’s interval for 2024/);
  await noJs.close();
});
