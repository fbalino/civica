import { expect, test } from "./harness/fixtures";
import type { Page } from "@playwright/test";

/**
 * The header comes back when the reader scrolls up, stays away from a jump the
 * site makes, and never lies over what was jumped to. Uses /glossary, which
 * docks a strip and needs no database, and a country page, whose strip has two
 * lines on a phone.
 */
const header = (page: Page) => page.locator("#site-header");
const state = (page: Page) => page.evaluate(() => document.documentElement.dataset.header ?? "rest");
const scrolled = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
/** How far the header and the strip reach down the window. */
const taken = (page: Page) => page.evaluate(() => Math.round(Math.max(
  0,
  ...[...document.querySelectorAll("#site-header, .section-nav")].map((bar) => bar.getBoundingClientRect().bottom),
)));

async function open(page: Page, path: string) {
  expect((await page.goto(path))?.status()).toBe(200);
  // The controller has started once it has seen a scroll.
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, 1500));
    await page.evaluate(() => window.scrollTo(0, 1501));
    return state(page);
  }).toBe("parked");
}

async function wheel(page: Page, by: number) {
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, by);
}

test("scrolling up shows the header and scrolling down takes it away", async ({ page }) => {
  await open(page, "/glossary");
  await expect(header(page)).not.toBeInViewport();

  await wheel(page, -200);
  await expect(header(page)).toBeInViewport({ ratio: 1 });
  // The strip stands under it, not behind it.
  const strip = page.locator(".section-nav");
  await expect.poll(async () => Math.round((await strip.boundingBox())!.y - (await header(page).boundingBox())!.height)).toBe(0);

  await wheel(page, 200);
  await expect(header(page)).not.toBeInViewport();
  await expect.poll(async () => Math.round((await strip.boundingBox())!.y)).toBe(0);
});

test("a small movement and a scroll the site makes leave it away", async ({ page }) => {
  await open(page, "/glossary");
  await wheel(page, -10);
  await page.waitForTimeout(400);
  expect(await state(page)).toBe("parked");
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.waitForTimeout(400);
  expect(await state(page)).toBe("parked");
});

test("a jump to a section never covers its heading", async ({ page }) => {
  await open(page, "/glossary");
  const link = page.locator(".section-nav__track a").nth(1);
  const id = (await link.getAttribute("href"))!.slice(1);
  const clear = async () => (await page.locator(`[id="${id}"]`).boundingBox())!.y - (await taken(page));

  await link.click();
  await expect.poll(() => state(page)).not.toBe("shown");
  await expect.poll(clear).toBeGreaterThanOrEqual(0);

  // With the header showing, and a jump that goes back up the page.
  await page.evaluate(() => window.scrollBy(0, 3000));
  await wheel(page, -200);
  await expect(header(page)).toBeInViewport({ ratio: 1 });
  await page.evaluate((target) => document.getElementById(target)!.scrollIntoView(), id);
  await expect(header(page)).toBeInViewport({ ratio: 1 });
  await expect.poll(clear).toBeGreaterThanOrEqual(0);

  // Following a link puts the header away again before the jump.
  await link.click();
  await expect(header(page)).not.toBeInViewport();
  await expect.poll(clear).toBeGreaterThanOrEqual(0);
});

test("the keyboard reaching the header brings it into view where the reader is", async ({ page }) => {
  await open(page, "/glossary");
  // From the first thing in the strip, back one step.
  await page.locator(".section-nav a").first().evaluate((link: HTMLElement) => link.focus({ preventScroll: true }));
  const before = await scrolled(page);
  await page.keyboard.press("Shift+Tab");
  await expect(header(page).locator(":focus-visible")).toBeInViewport({ ratio: 1 });
  expect(await scrolled(page)).toBe(before);
});

test("an open menu holds the header still", async ({ page }) => {
  await open(page, "/glossary");
  await wheel(page, -200);
  await header(page).getByRole("button", { name: "Find a country" }).click();
  await wheel(page, 400);
  await page.waitForTimeout(400);
  await expect(header(page)).toBeInViewport({ ratio: 1 });
});

test("without motion it appears in place", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/glossary");
  await wheel(page, -200);
  await expect.poll(() => state(page)).toBe("shown");
  expect(await header(page).evaluate((element) => [element.getBoundingClientRect().top, getComputedStyle(element).transitionDuration])).toEqual([0, "0s"]);
});

test("on a phone the header and a country's strip take about 100px together", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/country/uruguay");
  const sections = page.locator(".section-nav__track");
  await expect(sections).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 3000));
  const place = () => page.evaluate(() => Math.round(document.getElementById("sources")!.getBoundingClientRect().top + window.scrollY));
  const before = await place();

  await expect(page.locator(".section-nav__home")).toBeInViewport();
  await wheel(page, -200);
  await expect(header(page)).toBeInViewport({ ratio: 1 });
  await expect.poll(() => taken(page)).toBeLessThanOrEqual(100);
  await expect(sections).toBeHidden();
  // The header names the site now, so the strip does not say it again.
  await expect(page.locator(".section-nav__home")).toBeHidden();
  // Nothing under the strip moved.
  expect(await place()).toBe(before);

  await wheel(page, 200);
  await expect(sections).toBeVisible();
  expect(await place()).toBe(before);
});

test.describe("by touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("one finger that turns back brings the header", async ({ page }) => {
    await open(page, "/glossary");
    const touch = await page.context().newCDPSession(page);
    const at = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
      touch.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] });
    /** Without lifting: up the glass by 240px, then back down by 120px. */
    await at("touchStart", 600);
    for (let y = 580; y >= 360; y -= 20) await at("touchMove", y);
    expect(await state(page)).not.toBe("shown");
    for (let y = 380; y <= 480; y += 20) await at("touchMove", y);
    await at("touchEnd");
    await expect.poll(() => state(page)).toBe("shown");
  });
});

test("on a phone no third bar stands under the header and the strip", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/country/uruguay/constitution");
  await page.evaluate(() => window.scrollTo(0, 4000));
  await wheel(page, -200);
  await expect(header(page)).toBeInViewport({ ratio: 1 });
  // Everything pinned near the top, whatever it is.
  await expect.poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll("body *")]
    .filter((element) => getComputedStyle(element).position === "sticky")
    .map((element) => element.getBoundingClientRect())
    .filter(({ top, height, width }) => height > 0 && width > 200 && top >= 0 && top < 160)
    .map(({ bottom }) => Math.round(bottom))))).toBeLessThanOrEqual(100);
});
