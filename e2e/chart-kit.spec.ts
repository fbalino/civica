import type { Locator, Page } from "@playwright/test";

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

const RULE_OF_LAW = "Rule of law: only Uruguay and Chile lie wholly above zero";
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
  const chart = (await open(page, "IntervalRows", RULE_OF_LAW));
  await expect(reader(chart)).toHaveCount(1);
  await expect(chart.locator('.chart-stage [tabindex="0"]')).toHaveCount(1);
  await reader(chart).focus();
  await page.keyboard.press("Home");
  await expect(reader(chart)).toHaveAttribute("aria-valuetext", "Uruguay. Estimate: 0.95. 90% interval: 0.70 to 1.20");
  await page.keyboard.press("End");
  await expect(reader(chart)).toHaveAttribute("aria-valuetext", /^Venezuela\. Estimate: −2\.20/);
  await expect(readout(chart)).toContainText("Venezuela");
  expect(await covered(chart)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(readout(chart)).toHaveCount(0);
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
  await expect(reader((await open(page, "IntervalRows", RULE_OF_LAW)))).toHaveCount(1);
  await expect(page.locator('[data-motion="wait"]')).toHaveCount(0);
});

test("choosing another country names its parties and says which are left out", async ({ page }) => {
  const chart = (await open(page, "PartyScatter", "Example: one country’s parties among all the others"));
  const country = chart.getByLabel("Country", { exact: true });
  await waitForReactHydration(country);
  await country.selectOption("cedar");
  await expect(chart.locator(".chart-label:visible", { hasText: "Liberal Forum, 2017" })).toHaveCount(1);
  await expect(chart.getByRole("status")).toContainText("Cedar: 4 parties");
  await expect(chart).toContainText("Independents: no coded position");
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
