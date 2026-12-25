/** EXP-027 — reader research visuals keep a source, equivalent, and data path. */
import {
  expect,
  test,
  waitForReactHydration,
} from "./harness/fixtures";

test.describe("EXP-027 — research visualization equivalents", () => {
  test("Atlas map has an accessible name, source disclosure, table, and permitted release", async ({
    page,
    errors,
  }) => {
    await page.goto("/atlas?layer=income", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});

    await expect(
      page.getByRole("img", {
        name: "World map colored by Income group (World Bank)",
      }),
    ).toBeVisible();
    const disclosure = page.getByRole("region", {
      name: "Income group (World Bank) map data disclosure",
    });
    await disclosure.scrollIntoViewIfNeeded();
    await expect(disclosure.getByText("Source and vintage", { exact: true })).toBeVisible();
    await expect(
      disclosure.getByRole("link", {
        name: "Download the permitted Atlas release (JSON gzip)",
      }),
    ).toHaveAttribute("href", "/downloads/civica-atlas-2026-07-11.json.gz");

    const tableToggle = disclosure.locator("summary", { hasText: "Show every mapped country and its value in this layer" });
    await tableToggle.focus();
    await page.keyboard.press("Enter");
    await expect(
      disclosure.getByRole("table", {
        name: "Income group (World Bank) table alternative",
      }),
    ).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("methodology weights pair the bar with the complete table on the page", async ({
    page,
    errors,
  }) => {
    await page.goto("/civica-index/methodology", { waitUntil: "networkidle" });

    const disclosure = page.getByRole("region", {
      name: "Historical Civica Index dimension weights data disclosure",
    });
    await disclosure.scrollIntoViewIfNeeded();
    await expect(disclosure).toContainText("A candidate or unavailable component is not silently assigned a zero weight.");
    await expect(
      disclosure.getByRole("link", {
        name: "Read every weight in the dimension table above",
      }),
    ).toHaveAttribute("href", "#dimension-weights-table");
    await expect(page.locator("table#dimension-weights-table")).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("the membership map carries its table, its limits, and the source's terms", async ({ page, errors }) => {
    await page.goto("/organizations/nato", { waitUntil: "networkidle" });
    // The names lead on a partial list, and the map is folded under them.
    await expect(page.getByRole("heading", { level: 2, name: /^\d+ of 32 members are on record here/ })).toBeVisible();
    await page.locator("summary", { hasText: "The same list on a map" }).press("Enter");
    const figure = page.getByRole("figure", { name: "The members on record" });
    await expect(figure).toContainText("A hatched country may be a member too.");
    await expect(figure.getByRole("link", { name: "source-rights policy" })).toHaveAttribute("href", "/licensing#rights-manifest");
    await figure.locator("summary", { hasText: "Show this chart as a table" }).press("Enter");
    await expect(figure.getByRole("row", { name: /^Canada Member on record/ })).toBeVisible();
    await expect(figure.getByRole("row", { name: /^Brazil Not recorded/ })).toBeVisible();
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("the party positions carry every party in a table, with why some are not drawn", async ({ page, errors }) => {
    await page.goto("/parties", { waitUntil: "networkidle" });
    const figure = page.getByRole("figure", { name: /experts placed parties/ });
    await expect(figure).toContainText("cannot be downloaded here");
    await expect(figure.getByRole("link", { name: "source-rights policy" })).toHaveAttribute("href", "/licensing#rights-manifest");
    await figure.locator("summary", { hasText: "Show this chart as a table" }).press("Enter");
    await expect(figure.getByRole("table")).toContainText(/No, last coded in \d{4}/);
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("country legislature and tenure views disclose exact rows beside their visuals", async ({
    page,
    errors,
  }) => {
    await page.goto("/country/france/civica-data?section=legislature", {
      waitUntil: "networkidle",
    });

    const legislature = page.getByRole("region", {
      name: "Legislature composition data disclosure",
    });
    await legislature.scrollIntoViewIfNeeded();
    await expect(legislature).toContainText("neither implies zero seats");
    await legislature.locator("summary", { hasText: "Show legislature composition table" }).press("Enter");
    await expect(
      legislature.getByRole("table", {
        name: "France legislature composition data table",
      }),
    ).toBeVisible();

    const tenure = page.getByRole("region", {
      name: "Current-officeholder tenure data disclosure",
    });
    await tenure.scrollIntoViewIfNeeded();
    await expect(
      tenure.getByRole("link", {
        name: "Download officeholder rows, current and former, as JSON",
      }),
    ).toHaveAttribute("href", "/api/countries/france/leaders");
    await tenure.locator("summary", { hasText: "Show tenure timeline table" }).press("Enter");
    await expect(
      tenure.getByRole("table", {
        name: "France current-officeholder tenure data table",
      }),
    ).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("compare indicator chart exposes its source-native table and matching country export", async ({
    page,
    errors,
  }) => {
    await page.goto("/compare?c=france&c=japan", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});

    const longitudinal = page.locator("#longitudinal");
    const ruleOfLaw = longitudinal.getByRole("button", { name: "Rule of law" });
    await waitForReactHydration(ruleOfLaw);
    await ruleOfLaw.click();

    const disclosure = longitudinal.getByRole("region", {
      name: /comparison data disclosure/,
    });
    await disclosure.scrollIntoViewIfNeeded();
    await expect(disclosure).toContainText("Years without a published observation stay absent");
    await expect(
      disclosure.getByRole("link", { name: "Download France CSV" }),
    ).toHaveAttribute("href", /indicator=rl\.est/);

    const tableToggle = disclosure.locator("summary", { hasText: "Show source-native observation table" });
    await tableToggle.focus();
    await page.keyboard.press("Enter");
    await expect(
      disclosure.getByRole("table", { name: /comparison data table/ }),
    ).toBeVisible();

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});
