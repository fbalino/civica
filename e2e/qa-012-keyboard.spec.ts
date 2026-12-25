/** QA-012 — keyboard journeys for canonical shared controls. */
import {
  test,
  expect,
  VIEWPORTS,
  waitForReactHydration,
} from "./harness/fixtures";
import { moreMenu, phoneMenu } from "./harness/navigation";

const DESKTOP = VIEWPORTS.find((viewport) => viewport.name === "desktop")!;
const MOBILE = VIEWPORTS.find((viewport) => viewport.name === "small-mobile")!;

function requireControlledFixtureDatabase(): void {
  test.skip(
    process.env.E2E_PERFORMANCE_FIXTURE_DB !== "1",
    "This representative route needs the controlled read-only fixture database.",
  );
}

test.describe("QA-012 — keyboard journeys", () => {
  test("desktop More disclosure opens with Enter and restores focus on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: DESKTOP.width, height: DESKTOP.height });
    await page.goto("/", { waitUntil: "networkidle" });

    const { button: trigger } = moreMenu(page);
    await waitForReactHydration(trigger);
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  });

  test("the phone menu opens with Enter and returns focus to its trigger on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: MOBILE.width, height: MOBILE.height });
    // The interaction is client-owned. Waiting for network idle lets React
    // hydrate its delegated keyboard handler before we exercise it.
    await page.goto("/", { waitUntil: "networkidle" });

    const { button: trigger, panel } = phoneMenu(page);
    await waitForReactHydration(trigger);
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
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
    // The list of countries is fetched on first focus.
    await expect(page.getByRole("option", { name: /Switzerland/ })).toBeVisible();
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
    const layers = page.getByRole("radiogroup", { name: "Map data layer" });
    await expect(layers).toBeVisible();

    const selectedBefore = layers.getByRole("radio", { checked: true });
    await waitForReactHydration(selectedBefore);
    const before = await selectedBefore.getAttribute("value");
    await selectedBefore.focus();
    await page.keyboard.press("ArrowRight");

    const selectedAfter = layers.getByRole("radio", { checked: true });
    await expect(selectedAfter).toBeFocused();
    await expect(selectedAfter).not.toHaveAttribute("value", before ?? "");
  });

  test("a filter is the browser's own select, named by its label", async ({ page }) => {
    requireControlledFixtureDatabase();
    await page.goto("/parties", { waitUntil: "networkidle" });
    const region = page.getByRole("group", { name: "Filter parties" }).getByRole("combobox", { name: "Region" });
    await waitForReactHydration(region);
    await region.focus();
    await page.keyboard.type("Euro");
    await expect(region).toHaveValue(/Europe/);
    await expect(page.getByText(/^Showing [\d,]+ of [\d,]+ parties/)).toBeVisible();
  });

  test("sortable data tables respond to Enter and expose their new sort direction", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/rankings", { waitUntil: "networkidle" });

    const countryHeader = page
      .locator(".data-table thead th")
      .filter({ hasText: "Country" });
    const sortButton = countryHeader.getByRole("button");
    await waitForReactHydration(sortButton);
    await sortButton.focus();
    await page.keyboard.press("Enter");

    await expect(countryHeader).toHaveAttribute("aria-sort", "ascending");
    await expect(sortButton).toBeFocused();
  });

  test("indicator histories are one tab stop, read year by year with the arrow keys", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/country/switzerland/civica-data?section=longitudinal", {
      waitUntil: "networkidle",
    });

    const stage = page.locator("#longitudinal figure [tabindex='0']").first();
    await waitForReactHydration(stage);
    await stage.focus();
    // The reading names the year it is of, and each press moves to the next one.
    const reading = page.locator("#longitudinal figure").first().locator(".chart-readout");
    const year = async () => Number(/\d{4}/.exec((await reading.innerText()).trim())?.[0]);
    await expect(reading).toContainText(/\d{4}/);
    const from = await year();
    await page.keyboard.press("ArrowRight");
    await expect.poll(year).toBe(from + 1);
    await page.keyboard.press("ArrowRight");
    await expect.poll(year).toBe(from + 2);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(year).toBe(from + 1);
    await expect(stage).toBeFocused();
  });

  test("a constitution's contents move the reader, and the focus, to the article", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.goto("/country/switzerland/constitution", { waitUntil: "networkidle" });
    const link = page.getByRole("navigation", { name: /Contents of the constitution/ }).locator("a").nth(1);
    const target = (await link.getAttribute("href"))?.slice(1);
    await waitForReactHydration(link);
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(`[id="${target}"]`)).toBeFocused();
  });

  test("on a phone the bar over a country's data opens the sections, and Escape gives the focus back", async ({
    page,
  }) => {
    requireControlledFixtureDatabase();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/country/switzerland/civica-data", { waitUntil: "networkidle" });
    const bar = page.locator(".place-bar button");
    await waitForReactHydration(bar);
    await bar.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "Sections" });
    await expect(sheet.getByRole("link")).toHaveCount(11);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(bar).toBeFocused();
    await page.keyboard.press("Enter");
    await sheet.getByRole("link", { name: /Leaders/ }).click();
    await expect(page).toHaveURL(/#leaders$/);
    await expect(bar).toContainText("Leaders");
  });

  test("the way to a comparison opens on the comparison", async ({ page }) => {
    requireControlledFixtureDatabase();
    await page.goto("/country/japan/constitution", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Compare it by topic" }).click();
    await expect(page).toHaveURL(/\/constitution\/japan\?view=compare$/);
    await expect(page.getByRole("tab", { selected: true })).toHaveText("Compare by topic");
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
    await expect(mapDialog.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(mapDialog).toHaveCount(0);
    await expect(mapTrigger).toBeFocused();

    const photoTrigger = page.getByRole("button", { name: /Open \d+ photos?/ });
    await waitForReactHydration(photoTrigger);
    await photoTrigger.focus();
    await page.keyboard.press("Enter");
    const photoDialog = page.getByRole("dialog", { name: "Photo gallery" });
    await expect(photoDialog).toBeVisible();
    await expect(photoDialog.getByRole("button", { name: "Close" })).toBeFocused();

    // The page behind the dialog is out of reach.
    for (let press = 0; press < 6; press += 1) await page.keyboard.press("Tab");
    expect(await photoDialog.evaluate((dialog) => document.activeElement === document.body || dialog.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(photoDialog).toHaveCount(0);
    await expect(photoTrigger).toBeFocused();
  });

  test("citation formats change with the arrow keys", async ({ page }) => {
    requireControlledFixtureDatabase();
    await page.goto("/country/switzerland", { waitUntil: "networkidle" });
    await page.locator("details.cite-accordion > summary").press("Enter");

    const apa = page.getByRole("radio", { name: "APA" });
    await waitForReactHydration(apa);
    await apa.focus();
    await page.keyboard.press("ArrowRight");

    const bibtex = page.getByRole("radio", { name: "BibTeX" });
    await expect(bibtex).toBeFocused();
    await expect(bibtex).toBeChecked();
    await expect(page.locator("pre.cite-text")).toContainText("@");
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
