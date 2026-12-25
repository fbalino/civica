/** Elections, electoral systems, parties, leaders and organizations: what a reader can do on them. */
import { expect, measureHorizontalOverflow, test } from "./harness/fixtures";
import type { Page } from "@playwright/test";

const PATHS = ["/elections", "/elections/systems", "/parties", "/leaders", "/organizations", "/organizations/eu"];

const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

/** Chooses a country in a search on the page. */
async function choose(page: Page, field: string, country: string) {
  const search = page.getByRole("combobox", { name: field });
  await search.click();
  await search.fill(country);
  await page.getByRole("option", { name: new RegExp(country) }).first().click();
}

for (const width of [1440, 390]) {
  test(`every page fits ${width}px, opens on its heading, and stays short enough to read`, async ({ page, errors }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of PATHS) {
      await open(page, path);
      expect((await measureHorizontalOverflow(page)).overflow, path).toBeLessThanOrEqual(1);
      await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
      // /elections was 250,000 pixels tall on a phone, /leaders 108,000.
      expect(await page.evaluate(() => document.documentElement.scrollHeight), path).toBeLessThan(14_000);
    }
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
}

test("a country's elections open at the top and close again", async ({ page }) => {
  await open(page, "/elections");
  await choose(page, "Find a country's elections", "Uruguay");
  const panel = page.getByRole("region", { name: "Elections in Uruguay" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link", { name: "Uruguay" }).first()).toHaveAttribute("href", "/country/uruguay");
  await panel.getByRole("button", { name: "Close Uruguay" }).click();
  await expect(panel).toHaveCount(0);
});

test("filters narrow the past votes and say how many are left", async ({ page }) => {
  await open(page, "/elections");
  const past = page.locator("#past");
  const before = await past.getByRole("status").textContent();
  await past.getByRole("group", { name: "Filter past votes" }).getByText("Legislature", { exact: true }).click();
  await past.getByLabel("Only with seats by party").check();
  await expect(past.getByRole("status")).not.toHaveText(before!);
  await expect(past.getByText("Winner not on record")).toHaveCount(0);
  await past.getByRole("combobox", { name: "Region" }).selectOption("Oceania");
  await expect(past.locator("details.disclosure--row").first()).toHaveAttribute("open", "");
});

test("a year unfolds from the keyboard, and every vote is in the page without scripts", async ({ page, browser, baseURL }) => {
  await open(page, "/elections");
  const year = page.locator("#past details.disclosure--row").nth(1);
  await year.locator("> summary").focus();
  await page.keyboard.press("Enter");
  await expect(year).toHaveAttribute("open", "");
  const rows = await page.locator(".vote-rows > li").count();
  const plain = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const still = await plain.newPage();
  await still.goto("/elections");
  expect(await still.locator(".vote-rows > li").count()).toBe(rows);
  await plain.close();
});

test("each rule in the comparison leads to its explanation", async ({ page }) => {
  await open(page, "/elections/systems");
  await page.locator("#compared").getByRole("link", { name: "Block vote" }).first().click();
  await expect(page).toHaveURL(/#other$/);
  await expect(page.getByRole("heading", { level: 2, name: "Other systems" })).toBeInViewport();
});

test("the party picture changes country, and the table finds a party without its accents", async ({ page }) => {
  await open(page, "/parties");
  const figure = page.getByRole("figure", { name: /Where experts placed/ });
  await figure.getByRole("combobox", { name: "Country" }).selectOption({ label: "Germany" });
  await expect(figure.locator(".chart-legend")).toContainText(/CDU|SPD|Greens/);
  await page.getByRole("searchbox", { name: /Search parties/ }).fill("uruguay");
  await expect(page.getByRole("status").filter({ hasText: /^Showing/ })).toContainText(/Showing \d+ of/);
  await expect(page.getByRole("table", { name: /Parties holding seats/ }).getByRole("row").nth(1)).toContainText("Uruguay");
});

test("a leader is found by the name in their own alphabet", async ({ page }) => {
  await open(page, "/leaders");
  await page.getByRole("searchbox", { name: /Search leaders/ }).fill("تبون");
  await expect(page.getByRole("status").filter({ hasText: /^Showing/ })).toHaveText(/Showing 1 of/);
  await expect(page.getByRole("table", { name: /Heads of state/ })).toContainText("Algeria");
});

test("one country's memberships separate no from not known", async ({ page }) => {
  await open(page, "/organizations");
  await choose(page, "See one country's memberships", "Uruguay");
  const table = page.getByRole("table");
  await expect(table.getByRole("row", { name: /^UN / })).toContainText("Member");
  await expect(table.getByRole("row", { name: /^EU / })).toContainText("Not a member");
  await expect(table.getByRole("row", { name: /^NATO / })).toContainText("Not recorded");
});

test("on a phone the other organizations stay behind a button, and choosing one goes there", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/organizations/eu");
  await expect(page.getByRole("heading", { level: 1, name: "EU" })).toBeInViewport();
  await page.locator(".page-header__tools a, .page-header__tools button").first().click();
  const sheet = page.getByRole("dialog", { name: "Other organizations" });
  await sheet.getByRole("link", { name: "NATO" }).click();
  await expect(page).toHaveURL(/\/organizations\/nato$/);
  await expect(sheet).toHaveCount(0);
});
