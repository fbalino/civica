/**
 * QA-010 — critical reader journeys, part 2: content surfaces.
 *
 * elections, organizations, the Record (blog), methodology/citation, and API
 * docs. Runs under the QA-009 harness:
 * `npm run test:e2e -- qa-010-reader-journeys`.
 *
 * Read-only throughout: no form submissions, no mutations, no paid model
 * calls.
 */
import { test, expect, needsRecords } from "./harness/fixtures";

test.describe("elections (QA-010)", () => {
  test("elections index and electoral-systems explainer render", async ({
    page,
    errors,
  }) => {
    await page.goto("/elections");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "National elections, past and next",
      }),
    ).toBeVisible();

    await page.goto("/elections/systems");
    await expect(
      page.getByRole("heading", { level: 1, name: "How electoral systems work" }),
    ).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});

test.describe("organizations (QA-010)", () => {
  test("the list of organizations leads to one, and ECOWAS shows its members", async ({
    page,
    errors,
  }) => {
    needsRecords();
    const res = await page.goto("/organizations");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "International organizations" })).toBeVisible();
    await page.getByRole("table").getByRole("link", { name: "ECOWAS" }).click();
    await expect(page).toHaveURL(/\/organizations\/ecowas$/);
    await expect(page.getByRole("heading", { level: 1, name: "ECOWAS" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Nigeria" }).first()).toHaveAttribute("href", "/country/nigeria");

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});

test.describe("the Record / blog (QA-010)", () => {
  test("blog index and a real article render", async ({ page, errors }) => {
    await page.goto("/blog");
    await expect(page.getByRole("heading", { level: 1, name: "The Record" })).toBeVisible();
    // At least one article card links into /blog/<slug>.
    expect(await page.locator('a[href^="/blog/"]').count()).toBeGreaterThan(0);

    await page.goto("/blog/welcome-to-civica");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Welcome to Civica: A New Atlas of World Governance",
      }),
    ).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});

test.describe("methodology + citation (QA-010)", () => {
  test("the methodology page's Cite This Page accordion expands with real citation formats", async ({
    page,
    errors,
  }) => {
    await page.goto("/methodology");
    await expect(page.getByRole("heading", { level: 1, name: "Methodology" })).toBeVisible();

    const trigger = page.locator("details.cite-accordion > summary");
    await expect(trigger).toContainText("Cite this page");
    await trigger.click();

    const formats = page.getByRole("radiogroup", { name: "Citation format" });
    await expect(formats).toBeVisible();
    await expect(formats.getByRole("radio", { name: "APA" })).toBeVisible();
    await expect(formats.getByRole("radio", { name: "BibTeX" })).toBeVisible();
    await expect(page.locator("pre.cite-text")).not.toBeEmpty();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});

test.describe("API docs (QA-010)", () => {
  test("the API docs page renders endpoint sections", async ({ page, errors }) => {
    await page.goto("/api-docs");
    await expect(page.getByRole("heading", { level: 1, name: "Public API" })).toBeVisible();
    await expect(
      page.locator("#endpoints").getByRole("heading", { level: 2, name: "Endpoints" }),
    ).toBeVisible();
    expect(await page.locator("#endpoints .api-endpoint > summary code").count()).toBeGreaterThan(0);

    // The contents lead into a folded endpoint and open it.
    await page.getByRole("complementary", { name: "Page sections" }).getByRole("link", { name: "List countries" }).click();
    const endpoint = page.locator("details.api-endpoint", { has: page.locator("#countries") });
    await expect(endpoint).toHaveJSProperty("open", true);
    await expect(endpoint.getByRole("table", { name: "Parameters" })).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});
