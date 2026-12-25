import { expect, measureHorizontalOverflow, test } from "./harness/fixtures";

/**
 * The second page of a country has one job: how the country compares with all
 * others, and what Civica holds on it. What it once repeated from the first
 * page keeps its address and leads there.
 */
const MOVED = { government: "power", legislature: "legislature", leaders: "leaders", longitudinal: "evidence" };

test("an older address of a section that moved arrives at the section", async ({ page }) => {
  for (const [id, at] of Object.entries(MOVED)) {
    await page.goto(`/country/uruguay/civica-data#${id}`);
    await page.waitForURL(`**/country/uruguay#${at}`);
    await expect(page.locator(`[id="${at}"]`)).toHaveCount(1);
  }
});

test("without scripts the older address ends at a link to the section", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/country/uruguay/civica-data#leaders");
  await expect(page.locator("a#leaders")).toHaveAttribute("href", "/country/uruguay#leaders");
  await expect(page.locator("a#leaders")).toBeInViewport();
  // Everything the page draws is in its HTML.
  await expect(page.locator("#rankings .chart-strips")).toBeVisible();
  await context.close();
});

test("an old link to the evidence opens the fold it is in", async ({ page }) => {
  await page.goto("/country/uruguay/civica-data#governance-evidence");
  await expect(page.locator("#governance-evidence table").first()).toBeVisible();
});

test("the page repeats no chart of the first one, and one far value flattens no line", async ({ page }) => {
  await page.goto("/country/uruguay/civica-data");
  await expect(page.locator("main .seat-chamber, main .lead-principals")).toHaveCount(0);
  const inflation = page.locator("#conditions .chart-plot", { hasText: "Inflation" }).first();
  await expect(inflation).toContainText(/above 40\.0%/);
  for (const width of [390, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const { overflow, offenders } = await measureHorizontalOverflow(page);
    expect(overflow, `${width}px: ${offenders.join(", ")}`).toBeLessThanOrEqual(1);
  }
});
