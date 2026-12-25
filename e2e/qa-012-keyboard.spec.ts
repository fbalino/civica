/** QA-012 — keyboard journeys for canonical shared controls. */
import {
  test,
  expect,
  VIEWPORTS,
  waitForReactHydration,
} from "./harness/fixtures";

const DESKTOP = VIEWPORTS.find((viewport) => viewport.name === "desktop")!;
const MOBILE = VIEWPORTS.find((viewport) => viewport.name === "small-mobile")!;

function requireControlledFixtureDatabase(): void {
  test.skip(
    process.env.E2E_PERFORMANCE_FIXTURE_DB !== "1",
    "This representative route needs the controlled read-only fixture database.",
  );
}

test.describe("QA-012 — keyboard journeys", () => {
  test("desktop Explore disclosure opens with Enter and restores focus on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: DESKTOP.width, height: DESKTOP.height });
    await page.goto("/", { waitUntil: "networkidle" });

    const trigger = page.getByRole("button", { name: "Explore" });
    await waitForReactHydration(trigger);
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  });

  test("mobile navigation drawer traps focus and returns it to its trigger on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: MOBILE.width, height: MOBILE.height });
    // The interaction is client-owned. Waiting for network idle lets React
    // hydrate its delegated keyboard handler before we exercise it.
    await page.goto("/", { waitUntil: "networkidle" });

    const trigger = page.getByRole("button", { name: "Open menu" });
    await waitForReactHydration(trigger);
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Main menu" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Close menu" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Main menu" })).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("country search supports option selection entirely from the keyboard", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/", { waitUntil: "networkidle" });
    const search = page.getByRole("combobox", {
      name: "Search countries and areas",
    });
    await waitForReactHydration(search);
    await search.focus();
    await search.fill("Switzerland");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/country\/switzerland$/);
  });

  test("segmented controls use roving focus and arrow-key selection", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.setViewportSize({ width: DESKTOP.width, height: DESKTOP.height });
    await page.goto("/atlas", { waitUntil: "networkidle" });
    const tablist = page.getByRole("tablist", { name: "Map data layer" });
    await expect(tablist).toBeVisible();

    const selectedBefore = tablist.getByRole("tab", { selected: true });
    await waitForReactHydration(selectedBefore);
    const selectedName = await selectedBefore.getAttribute("aria-label") ?? await selectedBefore.textContent();
    await selectedBefore.focus();
    await page.keyboard.press("ArrowRight");

    const selectedAfter = tablist.getByRole("tab", { selected: true });
    await expect(selectedAfter).toBeFocused();
    await expect(selectedAfter).not.toHaveText(selectedName ?? "");
  });

  test("shared select menus support arrow navigation, selection, and focus return", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/parties", { waitUntil: "networkidle" });

    const trigger = page.getByRole("button", { name: "Filter by region" });
    await waitForReactHydration(trigger);
    await trigger.focus();
    await page.keyboard.press("Enter");

    const listbox = page.getByRole("listbox", { name: "Filter by region" });
    await expect(listbox).toBeVisible();
    await expect(listbox.getByRole("option", { selected: true })).toBeFocused();

    await page.keyboard.press("ArrowDown");
    const nextOption = listbox.getByRole("option").nth(1);
    await expect(nextOption).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(listbox).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("sortable data tables respond to Enter and expose their new sort direction", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/rankings", { waitUntil: "networkidle" });

    const countryHeader = page
      .locator(".sortable-data-table th")
      .filter({ hasText: "Country" });
    const sortButton = countryHeader.getByRole("button");
    await waitForReactHydration(sortButton);
    await sortButton.focus();
    await page.keyboard.press("Enter");

    await expect(countryHeader).toHaveAttribute("aria-sort", "ascending");
    await expect(sortButton).toBeFocused();
  });

  test("indicator trend charts expose their series toggles to the keyboard", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/country/switzerland/civica-data?section=longitudinal", {
      waitUntil: "networkidle",
    });

    const seriesToggle = page
      .getByRole("group", { name: "Toggle indicator series" })
      .getByRole("button")
      .first();
    await waitForReactHydration(seriesToggle);
    await expect(seriesToggle).toHaveAttribute("aria-pressed", "true");
    await seriesToggle.focus();
    await page.keyboard.press("Space");
    await expect(seriesToggle).toHaveAttribute("aria-pressed", "false");
    await expect(seriesToggle).toBeFocused();
  });

  test("organization membership maps are one picture, with member links in the list", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/organizations/un", { waitUntil: "networkidle" });

    const map = page.locator(".org-mini-map");
    await expect(map).toBeVisible();
    // The map is announced as a single image. The drawing's links are for the
    // pointer: real addresses, no tab stops, hidden from assistive technology.
    await expect(map).toHaveAttribute("aria-hidden", "true");
    await expect(map.locator("a").first()).toHaveAttribute("href", /^\/country\//);
    await expect(map.locator('a:not([tabindex="-1"])')).toHaveCount(0);
    await expect(page.getByRole("img", { name: /membership map/ })).toHaveCount(1);

    const countryLink = page.locator(".intl-mem-list--org a").first();
    await expect(countryLink).toHaveAttribute("href", /^\/country\//);
    await countryLink.focus();
    await expect(countryLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/country\//);
  });

  test("map and lightbox dialogs trap focus and restore their launchers", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/country/switzerland", { waitUntil: "networkidle" });

    const mapTrigger = page.getByRole("button", {
      name: "Explore the interactive map of Switzerland",
    });
    await waitForReactHydration(mapTrigger);
    await mapTrigger.focus();
    await page.keyboard.press("Enter");
    const mapDialog = page.getByRole("dialog", { name: "Map of Switzerland" });
    await expect(mapDialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Close map" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(mapDialog).toHaveCount(0);
    await expect(mapTrigger).toBeFocused();

    const photoTrigger = page.getByRole("button", { name: /Open \d+ photos/ });
    await waitForReactHydration(photoTrigger);
    await photoTrigger.focus();
    await page.keyboard.press("Enter");
    const photoDialog = page.getByRole("dialog", { name: "Photo gallery" });
    await expect(photoDialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Close" })).toBeFocused();

    // Close is first in the dialog; Shift+Tab must wrap to its final thumbnail.
    await page.keyboard.press("Shift+Tab");
    await expect(
      page.getByRole("button", { name: /Photo \d+/ }).last(),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(photoDialog).toHaveCount(0);
    await expect(photoTrigger).toBeFocused();
  });

  test("citation tabs use arrow-key roving focus", async ({ page }) => {
    requireControlledFixtureDatabase();
    await page.goto("/country/switzerland", { waitUntil: "networkidle" });
    await page.locator("summary.cite-accordion-summary").press("Enter");

    const apa = page.getByRole("tab", { name: "APA" });
    await waitForReactHydration(apa);
    await apa.focus();
    await page.keyboard.press("ArrowRight");

    const bibtex = page.getByRole("tab", { name: "BibTeX" });
    await expect(bibtex).toBeFocused();
    await expect(bibtex).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      await bibtex.getAttribute("id") ?? "",
    );
  });

  test("Atlas has a synchronized native country selector and explicit compare flow", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/atlas", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "World Atlas" })).toBeVisible();

    const controls = page.locator(".atlas-country-controls");
    await controls.locator("summary").press("Enter");
    const selector = page.getByRole("combobox", { name: "Select a country" });
    await waitForReactHydration(selector);
    await selector.focus();
    await expect(selector).toBeFocused();

    // Pointer selection writes back to the same native selector state. Germany
    // is a compact mainland geometry, so Playwright can click its visible paint
    // rather than the empty center of a multi-part country's bounding box.
    await page.locator('path[data-id="deu"]').first().click();
    await expect(selector).toHaveValue("deu");
    await expect(page.getByRole("status")).toHaveText(
      "Germany selected. Choose an action below.",
    );

    await selector.selectOption("fra");
    await expect(page.getByRole("status")).toHaveText(
      "France selected. Choose an action below.",
    );
    await expect(page.locator('path[data-id="fra"]').first()).toHaveAttribute(
      "data-selected",
      "1",
    );

    await page.getByRole("button", { name: "Add to comparison" }).click();
    await selector.selectOption("deu");
    await page.getByRole("button", { name: "Add to comparison" }).click();
    await expect(page.getByRole("button", { name: "Open compare" })).toBeEnabled();
  });
});
