import type { Page } from "@playwright/test";

import { auditAccessibility, formatA11yViolations } from "./harness/accessibility";
import { expect, measureHorizontalOverflow, test, waitForReactHydration } from "./harness/fixtures";
import { COUNTRY_SECTIONS } from "../src/lib/country/sections";

/**
 * The first page of a country, on real records: a republic, a country with one
 * chamber held back, one with no party seats at all, places without a
 * government of their own, and one the Factbook has no section on. What the
 * records say changes; what every page must have does not.
 */
const PLACES = ["uruguay", "austria", "somalia", "holy-see-vatican-city", "saint-vincent-and-the-grenadines", "greenland", "antarctica", "palestine"];

async function open(page: Page, slug: string, hash = "") {
  const response = await page.goto(`/country/${slug}${hash}`);
  // Another anchor of the page already open has no response of its own.
  if (response) expect(response.status(), slug).toBe(200);
  await waitForReactHydration(page.getByRole("navigation", { name: "Country sections" }).getByRole("link").first());
}

for (const slug of PLACES) {
  test(`${slug}: four answers, every part in order, and no sideways scroll`, async ({ page, errors }) => {
    await open(page, slug);
    await expect(page.locator(".answer-strip dt")).toHaveCount(4);
    // An answer that is not on record says so; no cell is ever empty.
    for (const answer of await page.locator(".answer-strip__answer").allInnerTexts()) expect(answer.trim()).not.toBe("");
    const order = await page.locator(".country-section").evaluateAll((parts) => parts.map(({ id }) => id));
    expect(order).toEqual(COUNTRY_SECTIONS.map(({ id }) => id));
    const ids = await page.evaluate(() => [...document.querySelectorAll("[id]")].map(({ id }) => id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), "ids used twice").toEqual([]);
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const { overflow, offenders } = await measureHorizontalOverflow(page);
      expect(overflow, `${width}px: ${offenders.join(", ")}`).toBeLessThanOrEqual(1);
    }
    expect(errors.pageErrors).toEqual([]);
  });
}

test("what the records do not say is said to be unknown, and by whom", async ({ page }) => {
  const answer = (question: RegExp) => page.locator(".answer-strip dl > div").filter({ has: page.locator("dt", { hasText: question }) });
  // A name read whole, a term that is over, and a forecast that is called one.
  await open(page, "san-marino");
  await expect(answer(/^Who governs/).locator(".answer-strip__answer").first()).toHaveText("Luca Beccari");
  await expect(answer(/^Last change/)).toContainText("No date on record");
  for (const figure of await page.locator(".country-record__when", { hasText: /20(?:2[89]|3\d)/ }).allInnerTexts()) expect(figure).toContain("forecast");
  // An appointed council has no election, and its renewal no turnout.
  await open(page, "saudi-arabia");
  await expect(answer(/^Who controls/)).toContainText("All members are appointed");
  await expect(answer(/^Next election/)).toContainText("No national election on record");
  await expect(page.locator("#elections")).not.toContainText("data pipeline");
  // Seats nobody has signed answer nothing.
  await open(page, "china");
  await expect(answer(/^Who controls/)).toContainText("names no publisher");
  await expect(answer(/^Who governs/).locator(".answer-strip__answer").first()).toHaveText("Xi Jinping");
});

test("the strip leads to the parts of the page and to the other two pages", async ({ page }) => {
  await open(page, "uruguay");
  const strip = page.getByRole("navigation", { name: "Country sections" });
  await expect(strip.locator('[aria-current="location"]')).toHaveCount(0);
  for (const label of ["Elections", "Where sources differ", "Almanac"]) {
    const link = strip.getByRole("link", { name: label, exact: true });
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "location");
    await expect(link).toBeInViewport();
  }
  await expect(strip.getByRole("link", { name: "Factbook" })).toHaveAttribute("aria-current", "page");
  await strip.getByRole("link", { name: "Constitution" }).click();
  await expect(page).toHaveURL(/\/country\/uruguay\/constitution$/);
  await expect(strip.getByRole("link", { name: "Elections", exact: true })).toHaveCount(0);
});

test("the count of sources beside a figure opens that figure's comparison", async ({ page }) => {
  await open(page, "uruguay");
  const comparison = page.locator("#sources-population-total");
  await expect(comparison).toBeHidden();
  await page.locator('.country-record a[href="#sources-population-total"]', { hasText: "sources" }).click();
  await expect(comparison).toBeVisible();
  await expect(comparison).toBeInViewport();
});

test("older links still reach what they named", async ({ page }) => {
  for (const id of ["government", "economy", "overview", "cite", "government--executive-branch"]) {
    await open(page, "uruguay", `#${id}`);
    await expect(page.locator(`[id="${id}"]`), id).toHaveCount(1);
  }
});

test("a phone and a tablet fold the long texts and give them back", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "uruguay");
  const background = page.getByText("in modern-day Uruguay in 1726", { exact: false });
  await expect(background).toBeHidden();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(background).toBeHidden();
  await page.getByRole("button", { name: "Read the background" }).click();
  await expect(background).toBeVisible();
});

test("a text that fits its two lines offers nothing to open", async ({ page }) => {
  await open(page, "uruguay");
  // Each text measures itself once it is live, which can be after the strip is.
  await expect.poll(() => page.locator(".long-text").evaluateAll((texts) =>
    texts.filter((text) => {
      const body = text.querySelector(".long-text__body")!;
      const button = text.querySelector<HTMLElement>(".long-text__more")!;
      return body.clientHeight > 0 && button.offsetHeight > 0 && body.scrollHeight <= body.clientHeight + 1;
    }).length,
  )).toBe(0);
});

test("the name of the country and its three pages stay in the docked strip at every width", async ({ page }) => {
  for (const path of ["saint-vincent-and-the-grenadines", "uruguay"]) {
    await open(page, path);
    const strip = page.getByRole("navigation", { name: "Country sections" });
    for (const width of [360, 390, 640, 768, 960, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const section of ["power", "sources"]) {
        const seen = await page.evaluate((id) => {
          document.getElementById(id)!.scrollIntoView();
          const room = document.documentElement.clientWidth;
          const pages = [...document.querySelectorAll(".section-nav__pages a")].map((link) => link.getBoundingClientRect());
          return {
            within: pages.map(({ left, right }) => left >= 0 && right <= room),
            apart: pages.slice(1).every(({ left }, i) => left >= pages[i].right),
            below: document.getElementById(id)!.getBoundingClientRect().top - document.querySelector(".section-nav")!.getBoundingClientRect().bottom,
          };
        }, section);
        expect(seen.within, `${path}, ${section} at ${width}px`).toEqual([true, true, true, true]);
        expect(seen.apart, `${path}, ${section} at ${width}px`).toBe(true);
        expect(seen.below, `${path}, ${section} at ${width}px`).toBeGreaterThanOrEqual(0);
        // The sections slide along, so the one being read is always there.
        await expect(strip.locator('[aria-current="location"]'), `${path} at ${width}px`).toBeInViewport({ ratio: 0.95 });
      }
    }
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`no accessibility problems, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await open(page, "uruguay");
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    const { violations } = await auditAccessibility(page);
    expect(formatA11yViolations(violations)).toBe("");
  });
}

test("on a phone a country opens at its name, and its tabs keep to the strip", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "uruguay");
  const top = () => page.evaluate(() => Math.round(window.scrollY));
  /** From wherever the reader is, by the search in the header. */
  const goTo = async (slug: string) => {
    await page.keyboard.press("Control+k");
    await page.locator("#site-search").getByRole("combobox").fill(slug);
    await expect(page.getByRole("option").first()).toBeVisible();
    await page.keyboard.press("Enter");
    await page.waitForURL(`**/country/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(new RegExp(slug, "i"));
  };
  await page.evaluate(() => window.scrollTo(0, 2500));
  await goTo("japan");
  expect(await top()).toBe(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();

  const strip = page.getByRole("navigation", { name: "Country sections" });
  await strip.getByRole("link", { name: "Among all states" }).click();
  await page.waitForURL("**/civica-data");
  await expect(strip).toBeInViewport();
  expect(await top()).toBeGreaterThan(0);

  // Back returns to the place that was left, not to the top.
  await strip.getByRole("link", { name: "Factbook" }).click();
  await page.waitForURL("**/country/japan");
  await page.evaluate(() => window.scrollTo(0, 2500));
  // In the page itself: the test's own click would first scroll the strip into view.
  await strip.getByRole("link", { name: "Compare Japan with another country" }).evaluate((link: HTMLElement) => link.click());
  await page.waitForURL("**/compare?c=japan");
  await page.goBack();
  await page.waitForURL("**/country/japan");
  await expect.poll(top).toBe(2500);
});

test("every page of a country leads to a comparison that starts with it", async ({ page }) => {
  await open(page, "uruguay");
  await expect(page.getByRole("link", { name: "Compare Uruguay with another country" })).toHaveAttribute("href", "/compare?c=uruguay");
});

test("two chambers side by side keep their lists apart, whatever a chamber is called", async ({ page }) => {
  // The result of one vote has a name twice as long as the chamber's own.
  await page.setViewportSize({ width: 1280, height: 1000 });
  await open(page, "japan");
  const [lower, upper] = await page.locator("#legislature .seat-chamber").evaluateAll((chambers) => chambers.map((chamber) => {
    const cells = [...chamber.querySelectorAll(".seat-list li > *")].map((cell) => cell.getBoundingClientRect());
    return { top: chamber.getBoundingClientRect().top, left: Math.min(...cells.map((cell) => cell.left)), right: Math.max(...cells.map((cell) => cell.right)) };
  }));
  expect(upper.top).toBe(lower.top);
  expect(lower.right).toBeLessThan(upper.left);
});

test("the parliament photograph stands close under its figure, in the drawing's column", async ({ page }) => {
  await open(page, "uruguay");
  const photo = page.locator("#legislature .plate[data-photograph]");
  for (const width of [390, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const seen = await photo.evaluate((plate) => {
      const figure = plate.previousElementSibling!;
      const box = plate.getBoundingClientRect();
      return { left: box.left - figure.querySelector(".chart-stage")!.getBoundingClientRect().left, gap: box.top - figure.getBoundingClientRect().bottom, caption: getComputedStyle(plate.querySelector("figcaption")!).fontSize };
    });
    expect(Math.abs(seen.left), `${width}px`).toBeLessThanOrEqual(1);
    expect(seen.gap, `${width}px`).toBeLessThanOrEqual(33);
    expect(seen.caption).toBe("14px");
  }
  // The next part keeps the distance it has from a figure without a picture.
  const below = () => page.locator("#legislature").evaluate((section) => {
    const parts = [...document.querySelectorAll(".country-section")];
    const last = section.lastElementChild!;
    const end = last.getBoundingClientRect().bottom - parseFloat(getComputedStyle(last).paddingBottom);
    return Math.round(parts[parts.indexOf(section) + 1].getBoundingClientRect().top - end);
  });
  const under = await below();
  await open(page, "pakistan");
  expect(Math.abs((await below()) - under)).toBeLessThanOrEqual(2);
});

test("source marks open cards without moving the page, and Evidence stays compact", async ({ page }) => {
  for (const slug of ["uruguay", "pakistan", "france"]) {
    await open(page, slug);
    const evidence = page.locator("#evidence figure");
    // At most two short visible note paragraphs plus the one compact footer row.
    const noteCount = await evidence.locator(".chart-figure__notes > p").count();
    expect(noteCount, slug).toBeLessThanOrEqual(2);
    await expect(evidence.locator(".chart-figure__foot .source-line a").first()).toBeVisible();
    await expect(evidence.locator('.chart-figure__foot button[aria-label="About this chart"]')).toBeVisible();
    await expect(evidence.locator(".chart-figure__table > summary")).toContainText("as a table");
  }

  // On France (already open): clicking a source mark never moves the page.
  const mark = page.locator("#evidence .source-mark a").first();
  await mark.scrollIntoViewIfNeeded();
  await expect(mark).toHaveAttribute("aria-haspopup", "dialog");
  const scrollBefore = await page.evaluate(() => Math.round(window.scrollY));
  await mark.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  expect(Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - scrollBefore)).toBeLessThanOrEqual(2);
  await dialog.getByRole("link", { name: "See all sources" }).click();
  await expect(page.getByRole("button", { name: "Back to where you were" })).toBeVisible();
  await page.getByRole("button", { name: "Back to where you were" }).click();
  await expect(mark).toBeFocused();

  // Clicking a short publisher name in the chart footer opens its source card too.
  const publisher = page.locator("#evidence .chart-figure__foot .source-line a").first();
  await publisher.click();
  await expect(page.getByRole("dialog", { name: /V-Dem/ })).toBeVisible();
  await page.keyboard.press("Escape");

  // "About this chart" holds the interval note, calculation, and series link.
  await page.locator('#evidence button[aria-label="About this chart"]').click();
  const about = page.getByRole("dialog", { name: "About this chart" });
  await expect(about).toBeVisible();
  await expect(about).toContainText(/uncertainty interval/);
  await expect(about.getByRole("link", { name: /series definitions, breaks in comparability/ })).toBeVisible();
  await page.keyboard.press("Escape");
});
