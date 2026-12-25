/** ATL-014 — source-native Compare evidence contract. */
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
    test(`Compare keeps source-native evidence on ${viewport.name}/${theme}`, async ({
      page,
      errors,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto("/compare?c=france&c=japan", {
        waitUntil: "domcontentloaded",
      });
      await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});
      await setTheme(page, theme);

      await expect(page).toHaveURL(/\/compare\?c=france&c=japan$/);
      const overview = page.locator("#overview");
      await expect(overview).toBeVisible();
      await expect(overview).not.toContainText("Democracy Index");
      await expect(overview).not.toContainText("Civica Index");

      const longitudinal = page.locator("#longitudinal");
      await longitudinal.scrollIntoViewIfNeeded();
      // Every publisher has its own panel; the years are the only choice.
      const years = longitudinal.getByRole("radio", { name: "25 years" });
      await waitForReactHydration(years);
      await years.check({ force: true });
      await expect(longitudinal).toContainText("Rule of law");
      await expect(longitudinal).toContainText("World Bank WGI");
      await longitudinal.locator("summary", { hasText: "Definitions, years held, and downloads" }).click();
      await expect(longitudinal).toContainText("Publisher vintage");
      await expect(
        longitudinal.locator('a[href*="indicator=rl.est"][href*="source=worldbank_wgi"]'),
        // JSON and CSV for each country.
      ).toHaveCount(4);

      if (process.env.ATL014_CAPTURE_DIR) {
        await page.screenshot({
          path: path.join(
            process.env.ATL014_CAPTURE_DIR,
            `compare-france-japan-${viewport.name}-${theme}.png`,
          ),
        });
      }

      expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual(
        [],
      );
    });
  }
}

for (const slugs of [
  ["algeria", "malta"],
  ["algeria", "malta", "nicaragua"],
]) {
  test(`Compare membership labels fit their cells on a phone, ${slugs.length} countries`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/compare?${slugs.map((slug) => `c=${slug}`).join("&")}`, {
      waitUntil: "domcontentloaded",
    });
    const cells = page.locator("#international > .table-frame tbody td");
    await expect(cells.first()).toBeVisible();
    const clipped = await cells.evaluateAll((labels) =>
      labels.flatMap((label) => {
        const cell = label.getBoundingClientRect();
        // Each line of a wrapped label is its own rectangle.
        const words = document.createRange();
        words.selectNodeContents(label);
        const overflow = Math.max(
          ...[...words.getClientRects()].map((line) =>
            Math.max(line.right - cell.right, cell.left - line.left),
          ),
        );
        // A label the reader cannot scroll to is as lost as a clipped one.
        const reachable =
          document.documentElement.scrollWidth <= window.innerWidth;
        return overflow > 0 || !reachable
          ? [`${label.textContent}: ${overflow.toFixed(1)}px`]
          : [];
      }),
    );
    expect(clipped).toEqual([]);
  });
}
