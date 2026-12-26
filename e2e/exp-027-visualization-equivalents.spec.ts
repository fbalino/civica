/** EXP-027 — reader research visuals keep a source, equivalent, and data path. */
import {
  needsRecords,
  expect,
  test,
  waitForReactHydration,
} from "./harness/fixtures";

test.describe("EXP-027 — research visualization equivalents", () => {
  test("Atlas map has an accessible name, source disclosure, table, and permitted release", async ({
    page,
    errors,
  }) => {
    needsRecords();
    await page.goto("/atlas?layer=income", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});

    const figure = page.getByRole("figure", { name: /states are high income in the World Bank’s groups$/ });
    await expect(figure.getByRole("application")).toBeVisible();
    await figure.locator(".chart-figure__source").scrollIntoViewIfNeeded();
    await expect(
      figure.getByRole("link", { name: /Download the atlas data/ }),
    ).toHaveAttribute("href", "/downloads/civica-atlas-2026-07-11.json.gz");

    const tableToggle = figure.locator("summary", { hasText: "Show this chart as a table" });
    await tableToggle.focus();
    await page.keyboard.press("Enter");
    await expect(figure.getByRole("table")).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("methodology weights pair the bar with the complete table on the page", async ({
    page,
    errors,
  }) => {
    await page.goto("/civica-index/methodology", { waitUntil: "networkidle" });

    const figure = page.getByRole("figure", { name: /weighs most in the archived formula/ });
    await figure.scrollIntoViewIfNeeded();
    await expect(figure).toContainText("A candidate or unavailable component is not silently assigned a zero weight.");
    await expect(figure.getByRole("link", { name: "Civica Index methodology and source-input record" })).toBeVisible();
    await expect(
      figure.getByRole("link", {
        name: "Read every weight in the dimension table below",
      }),
    ).toHaveAttribute("href", "#dimension-weights-table");
    await expect(page.locator("table#dimension-weights-table")).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("the membership map carries its table, its limits, and the source's terms", async ({ page, errors }) => {
    needsRecords();
    await page.goto("/organizations/nato", { waitUntil: "networkidle" });
    // The names lead on a partial list, and the map is folded under them.
    await expect(page.getByRole("heading", { level: 2, name: /^\d+ of 32 members are listed here/ })).toBeVisible();
    await page.locator("summary", { hasText: "The same list on a map" }).press("Enter");
    const figure = page.getByRole("figure", { name: "Listed members" });
    await expect(figure).toContainText("A hatched country may be a member too.");
    await figure.getByRole("button", { name: "About this chart" }).click();
    await expect(page.getByRole("dialog", { name: "About this chart" }).getByRole("link", { name: "source-rights policy" })).toHaveAttribute("href", "/licensing#rights-manifest");
    await page.keyboard.press("Escape");
    await figure.locator("summary", { hasText: "Show this chart as a table" }).press("Enter");
    await expect(figure.getByRole("row", { name: /^Canada Listed member/ })).toBeVisible();
    await expect(figure.getByRole("row", { name: /^Brazil Unknown/ })).toBeVisible();
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("the party positions carry every party in a table, with why some are not drawn", async ({ page, errors }) => {
    needsRecords();
    await page.goto("/parties", { waitUntil: "networkidle" });
    const figure = page.getByRole("figure", { name: /experts placed parties/ });
    await expect(figure).toContainText("cannot be downloaded here");
    await figure.getByRole("button", { name: "About this chart" }).click();
    await expect(page.getByRole("dialog", { name: "About this chart" }).getByRole("link", { name: "source-rights policy" })).toHaveAttribute("href", "/licensing#rights-manifest");
    await page.keyboard.press("Escape");
    await figure.locator("summary", { hasText: "Show this chart as a table" }).press("Enter");
    await expect(figure.getByRole("table")).toContainText(/No, last rated in \d{4}/);
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("country legislature and tenure views disclose exact rows beside their visuals", async ({
    page,
    errors,
  }) => {
    needsRecords();
    // An older address of a section that has moved to the first tab.
    await page.goto("/country/france/civica-data?section=legislature", {
      waitUntil: "networkidle",
    });
    await page.waitForURL("**/country/france#legislature");

    // The frame every chart of the kit stands in: a table, and the source.
    const legislature = page.locator("#legislature figure").first();
    await legislature.scrollIntoViewIfNeeded();
    await expect(legislature.locator("figcaption")).toContainText(/IPU Parline/);
    // The Senate's seats by party have no publisher on record, so nobody is credited and none is shown.
    await expect(legislature).toContainText("names no publisher for this chamber’s seats by party");
    await legislature.getByRole("button", { name: "About this chart" }).click();
    const aboutLegislature = page.getByRole("dialog", { name: "About this chart" });
    await expect(aboutLegislature.getByRole("link", { name: "terms" })).toHaveAttribute("href", "/licensing#rights-manifest");
    await page.keyboard.press("Escape");
    await legislature.locator("summary", { hasText: "Show this chart as a table" }).press("Enter");
    await expect(legislature.getByRole("table")).toBeVisible();

    const tenure = page.locator("figure#leaders");
    await tenure.scrollIntoViewIfNeeded();
    await expect(tenure.getByRole("link", { name: "Everybody on record, current and former, as JSON" })).toHaveAttribute("href", "/api/countries/france/leaders");
    await tenure.locator("summary", { hasText: "Show this chart as a table" }).press("Enter");
    await expect(tenure.getByRole("table")).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("compare indicator chart exposes its source-native table and matching country export", async ({
    page,
    errors,
  }) => {
    needsRecords();
    await page.goto("/compare?c=france&c=japan", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});

    const longitudinal = page.locator("#longitudinal");
    await waitForReactHydration(longitudinal.getByRole("radio", { name: "50 years" }));
    await longitudinal.scrollIntoViewIfNeeded();
    await expect(longitudinal).toContainText("a line breaks where a year has no value");

    const downloads = longitudinal.locator("summary", { hasText: "Definitions, years and downloads" });
    await downloads.focus();
    await page.keyboard.press("Enter");
    await expect(
      longitudinal.getByRole("link", { name: /Download CSV.*Rule of law.*France/ }),
    ).toHaveAttribute("href", /indicator=rl\.est/);

    const tableToggle = longitudinal.locator("summary", { hasText: "Show this chart as a table" });
    await tableToggle.focus();
    await page.keyboard.press("Enter");
    await expect(longitudinal.locator("figure").getByRole("table")).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});
