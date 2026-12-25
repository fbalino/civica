import { auditAccessibility, formatA11yViolations } from "./harness/accessibility";
import { DESIGN_SYSTEM_PATHS, partPath } from "./harness/design-system";
import { expect, measureHorizontalOverflow, setTheme, test, waitForReactHydration } from "./harness/fixtures";

/**
 * Every shared component and chart, in every state it is registered with, at
 * two widths and in both themes. The pages need no database, so a component
 * that breaks a rule fails here before any page uses it.
 */
for (const path of DESIGN_SYSTEM_PATHS) {
  for (const width of [1440, 390]) {
    test(`${path} is accessible and fits, ${width}px, both themes`, async ({ page, errors }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      // A map or a set of tiles becomes one tab stop with arrow keys when its scripts run.
      const last = page.locator("#main-content :is(a, button)").last();
      if ((await last.count()) > 0) await waitForReactHydration(last);
      for (const interactive of await page.locator(".world").all()) await expect(interactive).toHaveAttribute("data-interactive");
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        const { violations } = await auditAccessibility(page);
        expect(violations, `${theme}\n${formatA11yViolations(violations)}`).toEqual([]);
      }
      const { overflow, offenders } = await measureHorizontalOverflow(page);
      expect(overflow, offenders.join("\n")).toBeLessThanOrEqual(1);
      expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
    });
  }
}

test("the index finds a part by what it is for and leads to it", async ({ page }) => {
  await page.goto("/design-system");
  const search = page.getByRole("searchbox", { name: "Find a part" });
  await waitForReactHydration(search);
  await search.fill("missing value");
  await expect(page.getByRole("main").getByRole("status")).toHaveText(/^\d parts?$/);
  await search.fill("value that is not there");
  await page.getByRole("link", { name: "DataValueState" }).click();
  await expect(page).toHaveURL(new RegExp(`${partPath("DataValueState")}$`));
  await expect(page.locator("#DataValueState")).toBeInViewport();
  await page.locator("#DataValueState").getByText("Properties of DataValueState").click();
  await expect(page.locator("#DataValueState").getByText("status", { exact: true })).toBeVisible();
});

test("without scripts the index lists every part", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/design-system");
  await expect(page.getByRole("searchbox", { name: "Find a part" })).toBeHidden();
  await expect(page.getByRole("link", { name: "WorldMap" })).toBeVisible();
  await context.close();
});
