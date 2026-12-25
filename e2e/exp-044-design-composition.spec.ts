/** EXP-044: composition drift. Page shells and the directory: layout-system.spec.ts. */
import path from "node:path";
import type { Page } from "@playwright/test";
import {
  test,
  expect,
  setTheme,
  type Theme,
} from "./harness/fixtures";

const CAPTURE_DIR = process.env.EXP044_CAPTURE_DIR;

async function capture(
  page: Page,
  name: string,
) {
  if (!CAPTURE_DIR) return;
  await page.screenshot({
    path: path.join(CAPTURE_DIR, `${name}.png`),
    fullPage: false,
    // The developer-only typography lab is outside EXP-044's evidence scope.
    style: "[data-type-lab] { display: none !important; }",
  });
}

for (const theme of ["light", "dark"] as const satisfies Theme[]) {
  test(`Governance Change row is one hover surface — desktop/${theme}`, async ({
    page,
    errors,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/governance-change", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});
    await setTheme(page, theme);

    // The charts above keep their own tables folded; this is the page's table.
    const table = page.locator("#every-change");
    await expect(table.locator(".table-scroll")).toHaveCount(1);
    const row = table.locator(".data-table tbody tr").first();
    const cells = row.locator(":scope > th, :scope > td");
    await expect(row).toBeVisible();

    const before = await cells.evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        return {
          padding: style.paddingBlock,
          border: style.borderBottomColor,
          weight: style.fontWeight,
          align: style.textAlign,
        };
      }),
    );
    expect(before[0].align).toBe("start");
    expect(before[0].weight).toBe("500");
    expect(new Set(before.map((cell) => cell.padding)).size).toBe(1);
    expect(new Set(before.map((cell) => cell.border)).size).toBe(1);

    await row.hover();
    const hoverBackgrounds = await cells.evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).backgroundColor),
    );
    expect(new Set(hoverBackgrounds).size).toBe(1);
    expect(hoverBackgrounds[0]).not.toBe("rgba(0, 0, 0, 0)");

    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual(
      [],
    );
    await capture(page, `governance-change-desktop-${theme}`);
  });
}
