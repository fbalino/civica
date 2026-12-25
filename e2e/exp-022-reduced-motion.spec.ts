/** EXP-022 — reduced-motion behavior across editorial, map, menu, and dialogs. */
import { chooseCountry } from "./harness/country-search";
import {
  needsRecords,
  test,
  expect,
  waitForReactHydration,
} from "./harness/fixtures";
import { moreMenu } from "./harness/navigation";
import type { Locator, Page } from "@playwright/test";

async function preferReducedMotion(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
}

async function transitionDuration(locator: Locator) {
  return locator.evaluate((element) => getComputedStyle(element).transitionDuration);
}

test.describe("EXP-022 — reduced motion", () => {
  test("the home page is still and the header menu remains fully usable", async ({
    page,
    errors,
  }) => {
    await preferReducedMotion(page);
    await page.goto("/", { waitUntil: "networkidle" });

    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toBeVisible();
    await expect(title).toHaveCSS("opacity", "1");
    await expect(title).toHaveCSS("transform", "none");

    const { button: trigger, panel: menu } = moreMenu(page);
    await waitForReactHydration(trigger);
    await trigger.click();
    await expect(menu).toBeVisible();
    expect(await transitionDuration(menu)).toBe("0s");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("a change of map layer and of region is immediate", async ({
    page,
    errors,
  }) => {
    needsRecords();
    await preferReducedMotion(page);
    await page.goto("/atlas", { waitUntil: "networkidle" });

    const map = page.locator("#atlas-map");
    const income = map.getByRole("radio", { name: "Income, World Bank" });
    await waitForReactHydration(income);
    const brazil = map.locator('use[data-place="BRA"]').first();
    const before = await brazil.getAttribute("style");
    await income.check({ force: true });
    await expect(brazil).not.toHaveAttribute("style", before ?? "");
    expect(await transitionDuration(brazil)).toBe("0s");
    await chooseCountry(map, "Find a country on the map", "France");
    await expect(map.locator(".world-reading__name")).toHaveText("France");
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("map dialog opens and closes with no motion while preserving focus", async ({
    page,
    errors,
  }) => {
    needsRecords();
    await preferReducedMotion(page);
    await page.goto("/country/switzerland", { waitUntil: "networkidle" });

    const trigger = page.getByRole("button", {
      name: "Explore the interactive map of Switzerland",
    });
    await waitForReactHydration(trigger);
    await trigger.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog", { name: "Map of Switzerland" });
    await expect(dialog).toBeVisible();
    expect(await transitionDuration(dialog)).toBe("0s");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
});
