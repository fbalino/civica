/** EXP-033 — Reading a country on the world map, and going on from it. */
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
    test(`the map reads and leads on with keyboard, pointer, and ${viewport.name}/${theme}`, async ({
      page,
      errors,
    }) => {
      test.skip(
        process.env.E2E_PERFORMANCE_FIXTURE_DB !== "1",
        "This representative route needs the controlled read-only fixture database.",
      );
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      // The map's geometry request may remain open after useful content has
      // loaded, so Atlas must not use a network-idle navigation boundary.
      await page.goto("/atlas", { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});
      await setTheme(page, theme);

      await expect(page.getByRole("heading", { level: 1, name: "World map" })).toBeVisible();
      const map = page.locator("#atlas-map");
      const reading = map.locator(".world-reading");
      const finder = map.getByRole("combobox", { name: "Find a country" });
      await waitForReactHydration(finder);

      // A press on a country, a choice from the list, and the keyboard all
      // lead to the same reading.
      const brazil = map.locator('use[data-place="BRA"]').first();
      await brazil.scrollIntoViewIfNeeded();
      const box = await brazil.boundingBox();
      if (!box) throw new Error("Brazil is missing from the visible Atlas map.");
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(finder).toHaveValue("BRA");
      await expect(reading.locator(".world-reading__name")).toHaveText("Brazil");

      await finder.selectOption("FRA");
      await expect(reading.locator(".world-reading__name")).toHaveText("France");
      await expect(reading).toContainText("Capital");

      const surface = map.getByRole("application");
      await surface.focus();
      await page.keyboard.press("u");
      await page.keyboard.press("Enter");
      await expect(reading.locator(".world-reading__name")).toHaveText(/^U/);

      // One part of the world, and back.
      const parts = map.getByRole("radiogroup", { name: "Part of the world" });
      await parts.getByRole("radio", { name: "Europe" }).check({ force: true });
      await expect(map.locator(".world-frame")).toHaveAttribute("data-view", "europe");

      // A state too small to see in this view opens the one it belongs to.
      await finder.selectOption("NRU");
      await expect(map.locator(".world-frame")).toHaveAttribute("data-view", "oceania");

      // From the reading to the comparison, and to the country.
      await finder.selectOption("FRA");
      await expect(reading.getByRole("link", { name: "Open France" })).toHaveAttribute("href", "/country/france");
      const compare = reading.getByRole("link", { name: "Compare" });
      await compare.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/compare\?c=france/);

      expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
    });
  }
}
