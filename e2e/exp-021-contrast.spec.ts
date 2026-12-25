/** EXP-021 — contrast and non-color cues on canonical reader surfaces. */
import {
  needsRecords,
  test,
  expect,
  setTheme,
  THEMES,
  waitForReactHydration,
} from "./harness/fixtures";
import {
  auditAccessibility,
  formatA11yViolations,
} from "./harness/accessibility";

/** `records`: without them the page has nothing to audit. */
const SCENARIOS: { name: string; path: string; records?: boolean }[] = [
  { name: "design-system-states", path: "/design-system/notes" },
  { name: "atlas-map", path: "/atlas", records: true },
  { name: "index-weights", path: "/civica-index/methodology" },
  { name: "elections", path: "/elections", records: true },
  { name: "electoral-systems", path: "/elections/systems" },
  { name: "parties", path: "/parties", records: true },
  { name: "leaders", path: "/leaders", records: true },
  { name: "organizations", path: "/organizations" },
  { name: "organization", path: "/organizations/nato", records: true },
  { name: "conditions-codebook", path: "/civica-conditions/methodology" },
  {
    name: "indicator-chart",
    path: "/country/switzerland/civica-data?section=longitudinal",
    records: true,
  },
];

test.describe("EXP-021 — contrast and non-color communication", () => {
  for (const scenario of SCENARIOS) {
    for (const theme of THEMES) {
      test(`${scenario.name} has no WCAG A/AA violation in ${theme}`, async ({
        page,
        errors,
      }, testInfo) => {
        needsRecords(scenario.records);
        await page.goto(scenario.path, { waitUntil: "networkidle" });
        await setTheme(page, theme);
        await expect(page.locator("main")).toBeVisible();
        // A label on a fill changes its ink while the fill arrives, for under a second.
        await expect(page.locator('[data-motion="run"]')).toHaveCount(0);

        const audit = await auditAccessibility(page);
        await testInfo.attach(`axe-${scenario.name}-${theme}.json`, {
          body: JSON.stringify(audit, null, 2),
          contentType: "application/json",
        });
        expect(
          audit.violations,
          formatA11yViolations(audit.violations),
        ).toEqual([]);
        expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
      });
    }
  }

  test("source states and focus cues communicate more than color", async ({
    page,
    errors,
  }) => {
    await page.goto("/design-system/sources", { waitUntil: "networkidle" });

    const sourceStates = await page.locator(".source-dot[aria-label]").evaluateAll((dots) =>
      dots.map((dot) => ({
        state: dot.getAttribute("data-state"),
        label: dot.getAttribute("aria-label"),
      })),
    );
    expect(sourceStates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          state: expect.stringContaining("Live"),
          label: expect.stringContaining("state: Live"),
        }),
        expect.objectContaining({
          state: expect.stringContaining("Frozen"),
          label: expect.stringContaining("state: Frozen"),
        }),
        expect.objectContaining({
          state: expect.stringContaining("Experimental"),
          label: expect.stringContaining("state: Experimental"),
        }),
      ]),
    );
    for (const sourceState of sourceStates) {
      expect(sourceState.label).toContain("Source:");
      expect(sourceState.label).toContain("source timestamp:");
      expect(sourceState.label).toContain("rights:");
    }

    await page.goto("/design-system/actions", { waitUntil: "networkidle" });
    const primaryButton = page.getByRole("button", { name: "Compare", exact: true }).first();
    await waitForReactHydration(primaryButton);
    await primaryButton.focus();
    await expect(primaryButton).toHaveCSS("outline-style", "solid");
    await expect(primaryButton).toHaveCSS("outline-width", "2px");
    await expect(page.getByRole("button", { name: "Compare", exact: true, disabled: true })).toBeDisabled();
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });

  test("a seeded low-contrast semantic token is caught by the browser audit", async ({
    page,
  }) => {
    await page.goto("/design-system/notes", { waitUntil: "networkidle" });
    await page.addStyleTag({
      content: ":root { --ink-1: var(--rule-hair) !important; }",
    });

    const audit = await auditAccessibility(page);
    expect(audit.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "color-contrast" }),
      ]),
    );
  });
});
