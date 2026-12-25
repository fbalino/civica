/** Elections, electoral systems, parties, leaders and organizations: what a reader can do on them. */
import { expect, measureHorizontalOverflow, test, needsRecords } from "./harness/fixtures";
import type { Page } from "@playwright/test";

const PAGES = [
  { path: "/elections", records: true },
  { path: "/elections/systems", records: false },
  { path: "/parties", records: true },
  { path: "/leaders", records: true },
  { path: "/organizations", records: false },
  { path: "/organizations/eu", records: true },
];

const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

/** Chooses a country in a search on the page. */
async function choose(page: Page, field: string, country: string) {
  const search = page.getByRole("combobox", { name: field });
  await search.click();
  await search.fill(country);
  await page.getByRole("option", { name: new RegExp(country) }).first().click();
}

for (const { path, records } of PAGES) {
  for (const width of [1440, 390]) {
    test(`${path} fits ${width}px, opens on its heading, and stays short enough to read`, async ({ page, errors }) => {
      needsRecords(records);
      await page.setViewportSize({ width, height: 844 });
      await open(page, path);
      expect((await measureHorizontalOverflow(page)).overflow).toBeLessThanOrEqual(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      // /elections was 250,000 pixels tall on a phone, /leaders 108,000.
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(14_000);
      expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
    });
  }
}

test("a country's elections open at the top and close again", async ({ page }) => {
  needsRecords();
  await open(page, "/elections");
  await choose(page, "Find a country's elections", "Uruguay");
  const panel = page.getByRole("region", { name: "Elections in Uruguay" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link", { name: "Uruguay" }).first()).toHaveAttribute("href", "/country/uruguay");
  await panel.getByRole("button", { name: "Close Uruguay" }).click();
  await expect(panel).toHaveCount(0);
  // The button that closed it is gone, so the reader is back at the search.
  await expect(page.getByRole("combobox", { name: "Find a country's elections" })).toBeFocused();
});

test("filters narrow the past votes and say how many are left", async ({ page }) => {
  needsRecords();
  await open(page, "/elections");
  const past = page.locator("#past");
  const before = await past.getByRole("status").textContent();
  await past.getByRole("group", { name: "Filter past votes" }).getByText("Legislature", { exact: true }).click();
  await past.getByLabel("Only with seats by party").check();
  await expect(past.getByRole("status")).not.toHaveText(before!);
  await expect(past.getByText("No winner in the election record")).toHaveCount(0);
  await past.getByRole("combobox", { name: "Region" }).selectOption("Oceania");
  await expect(past.locator("details.disclosure--row").first()).toHaveAttribute("open", "");
});

test("a year unfolds from the keyboard, and every vote is in the page without scripts", async ({ page, browser, baseURL }) => {
  needsRecords();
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
  needsRecords();
  await open(page, "/parties");
  const figure = page.getByRole("figure", { name: /experts placed parties/ });
  const country = figure.getByRole("combobox", { name: "Country" });
  await country.selectOption({ label: "Germany" });
  await expect(figure.getByRole("status").first()).toContainText(/^Germany: of \d+ placed parties/);
  await expect(figure.locator(".chart-label:visible", { hasText: /CDU|SPD/ }).first()).toBeVisible();
  // Its two parties carry one record between them, so neither is drawn and the page says why.
  await country.selectOption({ label: "Slovenia" });
  await expect(figure).toContainText("No party of Slovenia has a position that can be drawn");
  await expect(figure).toContainText("Social Democrats (SD): shares one coded record with another party");
  await page.getByRole("searchbox", { name: /Search parties/ }).fill("uruguay");
  await expect(page.getByRole("status").filter({ hasText: /^Showing/ })).toContainText(/Showing \d+ of/);
  await expect(page.getByRole("table", { name: /Parties holding seats/ }).getByRole("row").nth(1)).toContainText("Uruguay");
});

test("a leader is found by the name in their own alphabet", async ({ page }) => {
  needsRecords();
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
  await expect(page.getByText(/^Uruguay: on record as a member of \d+ of these 23 organizations/)).toBeVisible();
  // The chosen country is a chip, not a bar across the page.
  const chip = await page.getByRole("button", { name: "Clear Uruguay" }).boundingBox();
  expect(chip!.width).toBeLessThan(200);
});

test("on a phone the other organizations stay behind a button, and choosing one goes there", async ({ page }) => {
  needsRecords();
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/organizations/eu");
  await expect(page.getByRole("heading", { level: 1, name: "EU" })).toBeInViewport();
  await page.locator(".page-header__tools a, .page-header__tools button").first().click();
  const sheet = page.getByRole("dialog", { name: "Other organizations" });
  await sheet.getByRole("link", { name: "NATO" }).click();
  await expect(page).toHaveURL(/\/organizations\/nato$/);
  await expect(sheet).toHaveCount(0);
});

test("a folded year starts no drawing until it is opened", async ({ page }) => {
  needsRecords();
  await page.goto("/elections", { waitUntil: "commit" });
  let most = 0;
  for (let i = 0; i < 20; i += 1) {
    most = Math.max(most, await page.evaluate(() => document.getAnimations().length));
    await page.waitForTimeout(50);
  }
  // It was 1,300 while every folded year held its bars back.
  expect(most).toBeLessThan(150);
});

test("a diagram unfolds under its family, and all of them are in the page", async ({ page }) => {
  await open(page, "/elections/systems");
  await expect(page.locator(".ballots-flow")).toHaveCount(7);
  const family = page.locator("#fptp");
  await family.getByText("How it counts").click();
  await expect(family.getByRole("figure", { name: /First past the post: party A gets/ })).toBeVisible();
});
