/**
 * EXP-015: the header's More menu and the phone menu, in a real browser. Every
 * destination in order, Tab through all of them, Escape back to the button,
 * and no accessibility violation while open.
 */
import type { Locator } from "@playwright/test";

import { EDITORIAL_NAV_ITEMS } from "../src/components/editorialNavItems";
import { EXPLORE_NAV_ITEMS, MORE_NAV_ITEMS } from "../src/components/exploreNavItems";
import { auditAccessibility, formatA11yViolations } from "./harness/accessibility";
import { expect, setTheme, test, THEMES, VIEWPORTS, waitForReactHydration } from "./harness/fixtures";
import { moreMenu, phoneMenu } from "./harness/navigation";

const DESKTOP = VIEWPORTS.find((viewport) => viewport.name === "desktop")!;
const MOBILE = VIEWPORTS.find((viewport) => viewport.name === "small-mobile")!;

const paths = (links: Locator) =>
  links.evaluateAll((items) => items.map((item) => new URL((item as HTMLAnchorElement).href).pathname));

for (const theme of THEMES) {
  test(`the More menu works from the keyboard in ${theme}`, async ({ page, errors }) => {
    await page.setViewportSize({ width: DESKTOP.width, height: DESKTOP.height });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/about", { waitUntil: "networkidle" });
    await setTheme(page, theme);

    const { button, panel } = moreMenu(page);
    await waitForReactHydration(button);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toHaveAttribute("id", (await button.getAttribute("aria-controls"))!);

    const links = panel.getByRole("link");
    const expected = [...MORE_NAV_ITEMS, ...EDITORIAL_NAV_ITEMS].map((item) => item.href);
    expect(await paths(links)).toEqual(expected);

    const audit = await auditAccessibility(page, ".nav-dropdown-menu");
    expect(audit.violations, formatA11yViolations(audit.violations)).toEqual([]);

    for (const index of expected.keys()) {
      await page.keyboard.press("Tab");
      await expect(links.nth(index)).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test(`the phone menu keeps Tab in the header and off the page in ${theme}`, async ({ page, errors }) => {
    await page.setViewportSize({ width: MOBILE.width, height: MOBILE.height });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/about", { waitUntil: "networkidle" });
    await setTheme(page, theme);

    const { button, panel } = phoneMenu(page);
    await waitForReactHydration(button);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toBeVisible();

    const links = panel.locator("nav > ul").getByRole("link");
    expect(await paths(links)).toEqual([...EXPLORE_NAV_ITEMS, ...EDITORIAL_NAV_ITEMS].map((item) => item.href));

    const audit = await auditAccessibility(page, "#site-menu");
    expect(audit.violations, formatA11yViolations(audit.violations)).toEqual([]);

    // The page behind is out of reach: past the last link comes the browser.
    // Every link on show, and the two sections that open.
    const stops = panel.locator("a:visible, summary");
    const count = await stops.count();
    for (let index = 0; index < count; index += 1) {
      await page.keyboard.press("Tab");
      await expect(stops.nth(index)).toBeFocused();
    }
    await panel.locator("a:visible").last().focus();
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => Boolean(document.activeElement?.closest("#main-content, .site-footer"))),
    ).toBe(false);

    await button.focus();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
}
