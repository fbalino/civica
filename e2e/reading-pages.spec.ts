/**
 * Long documents fold their detail. These tests hold what makes that safe: a
 * link always opens what it leads to, nothing needs a script to be read, and
 * the contents stay within reach.
 */
import { expect, test } from "./harness/fixtures";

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
