/**
 * Long documents fold their detail. These tests hold what makes that safe: a
 * link always opens what it leads to, nothing needs a script to be read, and
 * the contents stay within reach.
 */
import { expect, test, needsRecords } from "./harness/fixtures";

const RECONCILIATION = "/country/methodology/reconciliation";

test("an address that names a folded example opens it and lands on it", async ({ page, errors }) => {
  await page.goto(`${RECONCILIATION}#example-brazil-population`, { waitUntil: "networkidle" });
  const example = page.locator("details", { has: page.locator("#example-brazil-population") });
  await expect(example).toHaveJSProperty("open", true);
  await expect(page.locator("#example-brazil-population")).toBeInViewport();
  await expect(page.locator("details", { has: page.locator("#example-uk-inflation") })).toHaveJSProperty("open", false);
  expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
});

test("a glossary term opens from a related word, with the keyboard", async ({ page }) => {
  await page.goto("/glossary", { waitUntil: "networkidle" });
  const first = page.locator("details#accountability");
  await first.locator("summary").focus();
  await page.keyboard.press("Enter");
  const related = first.locator('a[href^="#"]').first();
  const target = (await related.getAttribute("href"))!;
  await related.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(`details${target}`)).toHaveJSProperty("open", true);
  await expect(page.locator(`details${target}`)).toBeInViewport();
});

test("the frozen examples and the six steps are in the page without scripts", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto(RECONCILIATION);
  await expect(page.locator("#example-marshall-islands")).toBeAttached();
  await expect(page.locator("body")).toContainText("CIA’s 82,011 stays demoted");
  await page.locator("details", { has: page.locator("#example-marshall-islands") }).locator("> summary").click();
  await expect(page.getByText("Resolver outcome.").last()).toBeVisible();
  await context.close();
});

test("on a phone the title comes before the contents, and the contents stay at the top", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/policies", { waitUntil: "networkidle" });
  const contents = page.getByRole("complementary", { name: "Page sections" });
  const order = await page.evaluate(() => {
    const title = document.querySelector("h1")!;
    const list = document.querySelector(".reader-sidebar")!;
    return title.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING;
  });
  expect(order).toBeTruthy();
  await contents.getByRole("link", { name: "Versioning" }).click();
  await expect.poll(async () => Math.round((await contents.boundingBox())!.y)).toBe(0);
  const strip = (await contents.boundingBox())!;
  const heading = (await page.locator("#versioning").boundingBox())!;
  expect(heading.y).toBeGreaterThanOrEqual(strip.y + strip.height);
  await expect(contents.getByRole("link", { name: "Versioning" })).toHaveClass(/is-active/);
});

test("The Record lists every article once and opens each with words", async ({ page }) => {
  await page.goto("/blog", { waitUntil: "networkidle" });
  const links = await page.locator('#main-content a[href^="/blog/"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
  expect(links.length).toBeGreaterThan(5);
  expect(new Set(links).size).toBe(links.length);
  await page.goto(links[0], { waitUntil: "networkidle" });
  await expect(page.locator(".record-prose > :first-child")).toHaveJSProperty("tagName", "P");
  // Every picture says what it is.
  expect(await page.locator(".plate").count()).toBe(await page.locator('.plate a[href="/licensing#imagery"]').count());
});

test("a contents list longer than its rail keeps the current part in sight and fades where there is more", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto("/api-docs", { waitUntil: "networkidle" });
  const contents = page.getByRole("complementary", { name: "Page sections" });
  await expect(contents).toHaveAttribute("data-hidden-after", "");
  await page.evaluate(() => document.getElementById("bulk-data")!.scrollIntoView());
  const at = await page.evaluate(() => scrollY);
  const current = contents.locator(".is-active");
  await expect(current).toHaveText("Bulk data");
  await expect(current).toBeInViewport({ ratio: 1 });
  await expect(contents).toHaveAttribute("data-hidden-before", "");
  // Moving the list must not move the page.
  expect(await page.evaluate(() => scrollY)).toBe(at);
});

test("on paper every comparison is open, with its reason and its steps", async ({ page }) => {
  needsRecords();
  await page.goto(RECONCILIATION, { waitUntil: "networkidle" });
  const why = page.getByRole("heading", { name: /^Why .+ figure is shown$/, includeHidden: true });
  const steps = page.getByText("Which records count", { exact: true });
  const comparisons = await why.count();
  expect(comparisons).toBeGreaterThan(1);
  await expect(why.last()).toBeHidden();
  await page.emulateMedia({ media: "print" });
  for (let i = 0; i < comparisons; i += 1) await expect(why.nth(i)).toBeVisible();
  await expect(steps.last()).toBeVisible();
});

test("a dispute says which figure Civica shows, how it stands, and prints no code", async ({ page }) => {
  needsRecords();
  await page.goto(`${RECONCILIATION}/disputes`, { waitUntil: "networkidle" });
  const rows = page.locator(".dispute");
  await expect(rows.first()).toContainText("Civica shows");
  const count = await rows.count();
  for (let i = 0; i < count; i += 1) await rows.nth(i).evaluate((row: HTMLDetailsElement) => { row.open = true; });
  const text = await page.locator(".disputes-list").innerText();
  expect(text).not.toMatch(/[a-z]_[a-z]|\b[AB] wins\b|\bcron\b|\bstale\b/);
  await rows.first().getByRole("button", { name: "Show audit history" }).first().click();
  await expect(rows.first().getByRole("button", { name: "Hide audit history" })).toBeVisible();
  await expect(page.getByText("Loading audit history")).toHaveCount(0);
  expect(await rows.first().innerText()).not.toMatch(/[a-z]_[a-z]/);
});

test("every backtest case is titled by a peak its own table prints, on a day that is judged", async ({ page }) => {
  needsRecords();
  await page.goto("/civica-index/methodology/pulse/backtest", { waitUntil: "networkidle" });
  const cases = await page.evaluate(() =>
    [...document.querySelectorAll("details.disclosure")].flatMap((part) => {
      const title = part.querySelector(".chart-figure__title")?.textContent;
      const table = [...part.querySelectorAll("table")].at(-1);
      return title && table ? [{ title, rows: [...table.tBodies[0].rows].map((row) => [...row.cells].map((cell) => cell.textContent!.trim())) }] : [];
    }),
  );
  const number = (text: string) => Number(text.replace("−", "-"));
  let compared = 0;
  for (const { title, rows } of cases) {
    const [, name, value, day] = /^(.+) moved furthest on the days judged, to ([+−]?[\d.]+) on day ([+−]?\d+)$/.exec(title) ?? [];
    if (!name) {
      expect(title).toMatch(/each to [+−][\d.]+$|^No dimension moved on the days judged$/);
      continue;
    }
    expect(number(day), title).toBeGreaterThanOrEqual(-30);
    expect(number(day), title).toBeLessThanOrEqual(90);
    // Nothing in the table went further, and where the table has the dimension it has the same peak.
    for (const [dimension, , peak, peakDay] of rows) {
      expect(Math.abs(number(peak)), title).toBeLessThanOrEqual(Math.abs(number(value)) + 0.05);
      if (dimension !== name) continue;
      compared += 1;
      expect(Math.abs(number(peak) - number(value)), title).toBeLessThanOrEqual(0.05);
      expect(number(peakDay), title).toBe(number(day));
    }
  }
  expect(compared).toBeGreaterThan(0);
});
