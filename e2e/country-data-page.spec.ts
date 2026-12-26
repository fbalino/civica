import { webkit } from "@playwright/test";

import { expect, measureHorizontalOverflow, test, waitForReactHydration } from "./harness/fixtures";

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

// Safari holds no place when something above the reader changes height, and
// only WebKit shows it. It is started here, whichever browser runs the file.
test("in WebKit, a link to a part of the first page lands below the docked strip", async ({ baseURL }) => {
  test.setTimeout(180_000);
  const browser = await webkit.launch();
  try {
    for (const slug of ["uruguay", "lebanon"]) {
      for (const width of [390, 1440]) {
        const page = await browser.newPage({ baseURL, viewport: { width, height: 844 } });
        await page.goto(`/country/${slug}/civica-data`);
        // Twice: it is the visit after the first that has everything to hand.
        for (const part of ["legislature", "legislature", "leaders", "power"]) {
          const link = page.locator(`.civica-data a[href="/country/${slug}#${part}"]`).filter({ visible: true }).first();
          await waitForReactHydration(link);
          // Every frame from the click on: how far the heading is below the strip.
          await page.evaluate((id) => {
            const seen: number[] = [];
            Object.assign(window, { seen });
            const look = () => {
              // The second page has an empty link under the same id.
              const part = document.querySelector(`[id="${id}"]:not(a)`);
              const heading = part?.querySelector("h2, h3") ?? part;
              const strip = document.querySelector(".section-nav--country");
              if (heading && strip) seen.push(heading.getBoundingClientRect().top - strip.getBoundingClientRect().bottom);
              if (seen.length < 90) requestAnimationFrame(look);
            };
            look();
          }, part);
          await link.click();
          await page.waitForURL(`**/country/${slug}#${part}`);
          await page.waitForFunction(() => (window as unknown as { seen: number[] }).seen.length >= 90);
          const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
          expect(Math.min(...seen), `${slug} #${part} at ${width}px`).toBeGreaterThanOrEqual(0);
          await page.evaluate(() => history.back());
          await expect(page.locator(".civica-data")).toBeVisible();
        }
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
});
