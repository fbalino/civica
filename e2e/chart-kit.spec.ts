import type { Locator, Page } from "@playwright/test";

import { chooseCountry } from "./harness/country-search";
import { partPath } from "./harness/design-system";
import { expect, test, waitForReactHydration } from "./harness/fixtures";

/**
 * What the chart kit does in the browser: how a mark is read, where the reading
 * stands, and how a drawing builds itself. The forms themselves are covered by
 * the unit tests beside them; this uses the chart pages of /design-system.
 */
const figure = (page: Page, title: string | RegExp) => page.locator("figure.chart-figure").filter({ has: page.getByRole("heading", { name: title }) });
const reader = (chart: Locator) => chart.getByRole("slider");
const readout = (chart: Locator) => chart.locator(".chart-readout");

const CHANGE = "Argentina rose most and Venezuela fell furthest in twenty years";
const INCOME = "Guyana has by far the highest GDP per person in South America";
const PANELS = "An invented country on five publishers’ own scales";
const WORLD = "Most low-income states are in Africa";

/** Words of the chart that the reading lies on. */
const covered = (chart: Locator) =>
  chart.evaluate((element) => {
    const bubble = element.querySelector(".chart-readout")?.getBoundingClientRect();
    if (!bubble) return ["no reading"];
    return [...element.querySelectorAll(".chart-stage .chart-tick, .chart-stage .chart-row__label, .chart-stage .chart-row__value, .chart-stage .chart-label")]
      .filter((word) => {
        const box = word.getBoundingClientRect();
        return box.width > 0 && box.left < bubble.right && box.right > bubble.left && box.top < bubble.bottom && box.bottom > bubble.top;
      })
      .map((word) => word.textContent);
  });

const open = async (page: Page, form: string, title: string | RegExp) => {
  // Without its anchor, so that the page starts at the top.
  await page.goto(partPath(form).split("#")[0]);
  return figure(page, title);
};

test("a chart is one tab stop that says each mark and closes with Escape", async ({ page }) => {
  const chart = (await open(page, "ChangeDumbbell", CHANGE));
  await expect(reader(chart)).toHaveCount(1);
  await expect(chart.locator('.chart-stage [tabindex="0"]')).toHaveCount(1);
  await reader(chart).focus();
  await page.keyboard.press("Home");
  await expect(reader(chart)).toHaveAttribute("aria-valuetext", "Argentina. 2004: −0.66. 2024: −0.25. Change: +0.41");
  await page.keyboard.press("End");
  await expect(reader(chart)).toHaveAttribute("aria-valuetext", /^Venezuela\. 2004: −1\.25\. 2024: −2\.20/);
  await expect(readout(chart)).toContainText("Venezuela");
  expect(await covered(chart)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(readout(chart)).toHaveCount(0);
});

test("a chart with one mark offers no slider that would lead nowhere", async ({ page }) => {
  const one = await open(page, "IntervalCurve", "Example: one country and the others its interval touches");
  const all = figure(page, "Example: a whole world on one publisher’s scale");
  await expect(reader(all)).toHaveCount(1);
  await expect(reader(one)).toHaveCount(0);
  await expect(one).not.toContainText("Arrow keys move through");
  // A pointer still reads it.
  // The layer of names lies over the dot, and lets the pointer through to the chart.
  await one.locator(".chart-dot").hover({ force: true });
  await expect(readout(one)).toHaveCount(1);
});

test("contrast themes keep the tiles, the lengths of the key, and what is chosen", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto(partPath("StateTiles"));
  const tiles = page.locator(".state-tiles").first();
  const ground = (selector: string) => tiles.locator(selector).first().evaluate((element) => getComputedStyle(element).backgroundColor);
  const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  for (const mark of [".state-tile__mark:not([data-empty]) > .state-tile__fill", ".state-tiles__key button > i", ".class-mark:not([data-empty])", ".segmented__item:has(:checked)"]) {
    expect(await ground(mark), mark).not.toBe(canvas);
  }
  expect(await ground(".segmented__item:not(:has(:checked))")).toBe(canvas);
});

test("the switch over a map shows where the keyboard is, before and after an arrow key", async ({ page }) => {
  await page.goto(partPath("StateTiles"));
  const choices = page.locator(".world-strip").getByRole("radio");
  await waitForReactHydration(choices.first());
  await page.locator(".world-strip input:checked").first().focus();
  await page.keyboard.press("ArrowRight");
  const ring = await page.evaluate(() => {
    const item = document.activeElement?.closest(".segmented__item") as HTMLElement;
    const strip = item.closest(".world-strip") as HTMLElement;
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(item);
    const reach = parseFloat(outlineWidth) + parseFloat(outlineOffset);
    return { outlineStyle, offset: parseFloat(outlineOffset), room: item.getBoundingClientRect().top - strip.getBoundingClientRect().top - reach };
  });
  // Outside the filled choice, and not cut off by the strip.
  expect(ring.outlineStyle).toBe("solid");
  expect(ring.offset).toBeGreaterThan(0);
  expect(ring.room).toBeGreaterThanOrEqual(-1);
});

test("pointing at a withheld panel reads nobody else's data", async ({ page }) => {
  const chart = (await open(page, "IndicatorPanels", PANELS));
  const plot = chart.locator(".chart-plot__area").first();
  await plot.hover();
  await expect(readout(chart)).toContainText("Institutions index");
  await chart.getByText("The publisher does not allow republication.").hover();
  await expect(readout(chart)).toHaveCount(0);
});

test("a drawing waits until it is seen, builds once and leaves nothing hidden", async ({ page }) => {
  // The first figure of a page is seen at once, so this takes one further down.
  const stage = (await open(page, "BarList", INCOME)).locator(".chart-stage");
  await expect(stage).toHaveAttribute("data-motion", "wait");
  // The answer does not wait for the drawing.
  await expect(stage.getByText("Uruguay", { exact: true })).toHaveCSS("opacity", "1");
  await stage.scrollIntoViewIfNeeded();
  await stage.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(stage).not.toHaveAttribute("data-motion", /./);
  await page.evaluate(() => window.scrollTo(0, 0));
  await stage.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(stage).not.toHaveAttribute("data-motion", /./);
});

test("with reduced motion no drawing is held back", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(reader((await open(page, "ChangeDumbbell", CHANGE)))).toHaveCount(1);
  await expect(page.locator('[data-motion="wait"]')).toHaveCount(0);
});

test("choosing another country names its parties and says which are left out", async ({ page }) => {
  const chart = (await open(page, "PartyScatter", "Example: one country’s parties among all the others"));
  const field = "Find a country in the chart";
  await waitForReactHydration(chart.getByRole("combobox", { name: field }));
  await chooseCountry(chart, field, "Cedar");
  await expect(chart.locator(".chart-label:visible", { hasText: "Liberal Forum, 2017" })).toHaveCount(1);
  await expect(chart.getByRole("status")).toContainText("Cedar: 4 parties");
  await expect(chart).toContainText("Independents: no coded position");
  // One with nothing to draw can be asked for too, and says why.
  await chooseCountry(chart, field, "Dogwood");
  await expect(chart.getByRole("status")).toContainText("No party of Dogwood has a position that can be drawn.");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("a tap docks the reading under the chart, and the map shows the whole world", async ({ page }) => {
    const chart = (await open(page, "IndicatorPanels", "Venezuela has moved away from Uruguay and Chile"));
    const plot = chart.locator(".chart-plot__area");
    await plot.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await plot.tap();
    await expect(readout(chart)).toContainText("Rule of Law");
    const [stage, bubble] = [await chart.locator(".chart-stage").boundingBox(), await readout(chart).boundingBox()];
    expect(bubble?.y).toBeGreaterThanOrEqual((stage?.y ?? 0) + (stage?.height ?? 0));

    const map = (await open(page, "WorldMap", WORLD));
    await map.scrollIntoViewIfNeeded();
    const visible = () =>
      map.locator(".world-frame").evaluate((scroller) => {
        const pane = scroller.getBoundingClientRect();
        return ["CAN", "MLI", "NZL"].every((code) => {
          const box = scroller.querySelector(`[data-place="${code}"]`)?.getBoundingClientRect();
          return box !== undefined && box.left >= pane.left && box.right <= pane.right;
        });
      });
    await expect.poll(visible).toBe(true);
  });
});
