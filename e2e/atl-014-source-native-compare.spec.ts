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
      const ruleOfLaw = longitudinal.getByRole("button", {
        name: "Rule of law",
      });
      await waitForReactHydration(ruleOfLaw);
      await ruleOfLaw.click();
      await expect(longitudinal).toContainText("Source: World Bank WGI");
      await expect(longitudinal).toContainText("Publisher vintage");
      await expect(
        longitudinal.locator('a[href*="indicator=rl.est"][href*="source=worldbank_wgi"]'),
        // JSON and CSV for each country, and the data disclosure's own CSV.
      ).toHaveCount(5);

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
    const cells = page.locator(
      "#international .compare-intl-member, #international .compare-intl-nonmember",
    );
    await expect(cells.first()).toBeVisible();
    const clipped = await cells.evaluateAll((labels) =>
      labels.flatMap((label) => {
        const cell = label.parentElement!.getBoundingClientRect();
        // Each line of a wrapped label is its own rectangle.
        const overflow = Math.max(
          ...[...label.getClientRects()].map((line) =>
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
