/** ATL-015 — Source-native map layer and table-alternative contract. */
import path from "node:path";
import {
  test,
  expect,
  VIEWPORTS,
  setTheme,
  waitForReactHydration,
  type Theme,
} from "./harness/fixtures";

const DESKTOP = VIEWPORTS.find((viewport) => viewport.name === "desktop")!;
const MOBILE = VIEWPORTS.find((viewport) => viewport.name === "small-mobile")!;

for (const viewport of [DESKTOP, MOBILE]) {
  for (const theme of ["light", "dark"] as const satisfies Theme[]) {
    test(`source-native map layers and table alternative work on ${viewport.name}/${theme}`, async ({
      page,
      errors,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto("/atlas?layer=income", { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});
      await setTheme(page, theme);

      const map = page.locator("#atlas-map");
      const layerSwitcher = map.getByRole("radiogroup", { name: "Colour the map by" });
      await expect(layerSwitcher).toBeVisible();
      const income = layerSwitcher.getByRole("radio", { name: "Income, World Bank" });
      await waitForReactHydration(income);
      // The address chose the layer.
      await expect(income).toBeChecked();
      await expect(map.locator(".world-key__title")).toHaveText("Income, World Bank");
      await expect(map.getByRole("button", { name: /High income/ })).toBeVisible();
      expect(await map.locator("use[data-place]").count()).toBeGreaterThan(100);
      // The title is about the layer on show, and says so again when the layer changes.
      await expect(map.getByRole("heading", { level: 2 })).toHaveText(/^\d+ of \d+ states are high income in the World Bank’s groups$/);
      await expect(map.locator(".chart-figure__description")).toContainText(/fiscal year \d{4}/);
      await layerSwitcher.getByRole("radio", { name: "Regime, V-Dem" }).check({ force: true });
      await expect(map.getByRole("heading", { level: 2 })).toHaveText(/democracies/);
      await expect(map.locator(".chart-figure__description")).toContainText("2022 or the nearest year with data");
      await income.check({ force: true });
      // Its note says when it was read and on what terms.
      const note = page.locator("#source-income");
      await expect(note).toContainText("World Bank");
      await expect(note).toContainText(/Read \w+ \d/);
      await expect(note).toContainText("CC BY 4.0");
      if (process.env.ATL015_CAPTURE_DIR) {
        await page.screenshot({
          path: path.join(
            process.env.ATL015_CAPTURE_DIR,
            `atlas-income-${viewport.name}-${theme}.png`,
          ),
        });
      }

      const tableDisclosure = map.locator("summary", { hasText: "Show this chart as a table" });
      await tableDisclosure.scrollIntoViewIfNeeded();
      await tableDisclosure.focus();
      await page.keyboard.press("Enter");
      const table = map.getByRole("table");
      await expect(table).toBeVisible();
      await expect(table.getByRole("columnheader")).toHaveText(["Country", "Regime, V-Dem", "Income, World Bank"]);

      // Choosing the first layer takes the choice out of the address again.
      await layerSwitcher.getByRole("radio", { name: "Regime, V-Dem" }).check({ force: true });
      await expect(page).toHaveURL(/\/atlas$/);
      if (process.env.ATL015_CAPTURE_DIR) {
        await page.screenshot({
          path: path.join(
            process.env.ATL015_CAPTURE_DIR,
            `atlas-income-table-${viewport.name}-${theme}.png`,
          ),
        });
      }

      expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual(
        [],
      );
    });
  }
}
