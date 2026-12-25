import type { Page } from "@playwright/test";

import { expect, test, waitForReactHydration } from "./harness/fixtures";

/**
 * What the shared controls do in a browser: focus, keys, closing, and where
 * things stand. They are used where /design-system shows them, so this needs no
 * database. What they render is covered by the unit tests beside them.
 */
const entry = (page: Page, name: string) => page.locator(`article#${name}`);
const PHONE = { width: 390, height: 844 };

test.beforeEach(async ({ page }) => {
  await page.goto("/design-system");
});

test.describe("Popover", () => {
  const card = (page: Page) => page.getByRole("dialog", { name: "Where this figure comes from" });

  test("a key opens it, Tab goes through it and on, and Escape gives the focus back", async ({ page }) => {
    const triggers = entry(page, "Popover").getByRole("button");
    await waitForReactHydration(triggers.first());
    await triggers.first().press("Enter");
    await expect(card(page)).toBeFocused();
    await expect(triggers.first()).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "How Civica chooses a source" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(card(page)).toHaveCount(0);
    await expect(triggers.first()).toBeFocused();

    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Tab");
    await expect(card(page)).toHaveCount(0);
    await expect(triggers.nth(1)).toBeFocused();
  });

  test("a resting pointer opens it, leaving closes it, and a click keeps it", async ({ page }) => {
    const trigger = entry(page, "Popover").getByRole("button", { name: "Rest here, or press" });
    await waitForReactHydration(trigger);
    await trigger.hover();
    await page.mouse.move(1, 1, { steps: 3 });
    await page.waitForTimeout(350);
    await expect(card(page)).toHaveCount(0);

    await trigger.hover();
    await expect(card(page)).toBeVisible();
    await card(page).hover();
    await page.waitForTimeout(350);
    await expect(card(page)).toBeVisible();
    await page.mouse.move(1, 1, { steps: 3 });
    await expect(card(page)).toHaveCount(0);

    await trigger.click();
    await page.mouse.move(1, 1, { steps: 3 });
    await page.waitForTimeout(350);
    await expect(card(page)).toBeVisible();
    await page.mouse.click(1, 1);
    await expect(card(page)).toHaveCount(0);
  });

  test("it stays whole inside the window and off its trigger", async ({ page }) => {
    const trigger = entry(page, "Popover").getByRole("button", { name: "A long card" });
    await waitForReactHydration(trigger);
    await trigger.click();
    const [opened, pressed] = [await card(page).boundingBox(), await trigger.boundingBox()];
    const window = page.viewportSize()!;
    expect(opened!.y).toBeGreaterThanOrEqual(0);
    expect(opened!.y + opened!.height).toBeLessThanOrEqual(window.height);
    expect(opened!.x + opened!.width <= pressed!.x || opened!.x >= pressed!.x + pressed!.width || opened!.y >= pressed!.y + pressed!.height || opened!.y + opened!.height <= pressed!.y).toBe(true);
  });

  test("on a phone it is a sheet", async ({ page }) => {
    await page.setViewportSize(PHONE);
    const trigger = entry(page, "Popover").getByRole("button", { name: "Press", exact: true });
    await waitForReactHydration(trigger);
    await trigger.click();
    await expect(card(page)).toBeVisible();
    expect(await card(page).evaluate((dialog) => dialog.matches(":modal"))).toBe(true);
    await page.getByRole("button", { name: "Done" }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});

test("a Sheet holds the focus, gives Escape to a card inside it first, and returns the focus", async ({ page }) => {
  const open = entry(page, "Sheet").getByRole("button", { name: "Open end" });
  await waitForReactHydration(open);
  await open.click();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  await expect(sheet.getByRole("button", { name: "Close" })).toBeFocused();
  await sheet.getByRole("button", { name: "Press" }).press("Enter");
  const card = sheet.getByRole("dialog", { name: "Where this figure comes from" });
  await expect(card).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("a Tooltip describes the control inside it and makes a bare mark a stop", async ({ page }) => {
  const [control, mark] = [entry(page, "Tooltip").getByRole("button"), entry(page, "Tooltip").getByRole("img")];
  await waitForReactHydration(control);
  await control.focus();
  await expect(control).toHaveAccessibleDescription("Opens above, or below when there is no room.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(mark).toBeFocused();
  await expect(mark).toHaveAccessibleDescription("The mark becomes a stop for the keyboard.");
});
