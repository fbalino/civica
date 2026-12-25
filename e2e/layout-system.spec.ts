/** Browser contract for the canonical page-width and country-directory system. */
import {
  test,
  expect,
  measureHorizontalOverflow,
  setTheme,
  type Theme,
} from "./harness/fixtures";

for (const viewport of [
  { name: "desktop", width: 1440, height: 900, columns: 5 },
  { name: "mobile", width: 390, height: 844, columns: 1 },
] as const) {
  for (const theme of ["light", "dark"] as const satisfies Theme[]) {
    test(`/country is filterable and sequential — ${viewport.name}/${theme}`, async ({
      page,
      errors,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto("/country", { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("load", { timeout: 20_000 }).catch(() => {});
      await setTheme(page, theme);

      const header = page.locator(".page-header");
      await expect(header.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(header.getByRole("combobox")).toBeVisible();

      // Every filter is a button of its own, a gap apart, wrapping as it must.
      const chips = await header
        .getByRole("group", { name: "Filter by region" })
        .getByRole("button")
        .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().toJSON() as DOMRect));
      expect(chips).toHaveLength(6);
      for (const [index, chip] of chips.entries()) {
        const next = chips[index + 1];
        if (next && next.top === chip.top) expect(next.left - chip.right).toBeGreaterThanOrEqual(4);
      }

      const directory = await page.evaluate(() => {
        const groups = [
          ...document.querySelectorAll<HTMLElement>(
            ".country-directory__group",
          ),
        ];
        const columns = getComputedStyle(
          document.querySelector(".country-directory__entries")!,
        ).gridTemplateColumns.split(" ").length;
        const first = document.querySelector(
          ".country-directory__item",
        ) as HTMLElement;
        return {
          ids: groups.slice(0, 5).map((group) => group.id),
          tops: groups.slice(0, 5).map((group) => group.offsetTop),
          columns,
          firstText: first.innerText,
        };
      });
      expect(directory.ids).toEqual([
        "country-letter-A",
        "country-letter-B",
        "country-letter-C",
        "country-letter-D",
        "country-letter-E",
      ]);
      if (viewport.name === "mobile") {
        // A phone shows one letter at a time.
        const letters = page.getByRole("group", { name: "Countries by first letter" });
        await letters.getByRole("button", { name: "C", exact: true }).click();
        await expect(page.getByRole("link", { name: /^Chile/ })).toBeVisible();
        await expect(page.getByRole("link", { name: /^Afghanistan/ })).toBeHidden();
        await letters.getByRole("button", { name: "A", exact: true }).click();
      } else {
        expect(directory.tops).toEqual([...directory.tops].sort((a, b) => a - b));
      }
      expect(directory.columns).toBe(viewport.columns);
      expect(directory.firstText).toContain("Afghanistan");
      // A member state needs no label; anything else says what it is.
      await expect(page.getByRole("link", { name: /^Aruba/ })).toHaveText(/Aruba, \S/);

      const overflow = await measureHorizontalOverflow(page);
      expect(overflow.overflow).toBeLessThanOrEqual(1);
      expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual(
        [],
      );
    });
  }
}

test("side columns take their widths from the shared tokens", async ({ page, errors }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const RAIL = 240;
  const CONTEXT = 320;
  for (const { route, shell, first, last } of [
    { route: "/methodology", shell: ".methodology-layout", first: RAIL },
    { route: "/country/andorra/constitution", shell: ".civica-data-body", first: RAIL },
    {
      route: "/constitution/united-states",
      shell: ".constitution-explorer:has(.constitution-reader-layout)",
      last: CONTEXT,
    },
    { route: "/constitution/united-states", shell: ".constitution-reader-layout", first: RAIL },
  ]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const element = page.locator(shell);
    await expect(element, route).toBeVisible();
    const columns = await element.evaluate((node) =>
      getComputedStyle(node).gridTemplateColumns.split(" ").map(Number.parseFloat),
    );
    if (first) expect(columns[0], `${route} ${shell}`).toBe(first);
    if (last) expect(columns.at(-1), `${route} ${shell}`).toBe(last);
  }
  expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
});

test("country reference shells use the compact rail at tablet width", async ({
  page,
  errors,
}) => {
  await page.setViewportSize({ width: 900, height: 900 });

  await page.goto("/country/andorra/constitution", {
    waitUntil: "domcontentloaded",
  });
  const civicaDataBody = page.locator(".civica-data-body");
  await expect(civicaDataBody).toBeVisible();
  expect(
    await civicaDataBody.evaluate(
      (element) => getComputedStyle(element).gridTemplateColumns,
    ),
  ).toMatch(/^200px /);
  const overflow = await measureHorizontalOverflow(page);
  expect(overflow.overflow).toBeLessThanOrEqual(1);
  expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
});
