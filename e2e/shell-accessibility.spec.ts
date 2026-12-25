/**
 * Shared-shell behaviour that every page inherits: theme before paint, stable
 * hydration, the skip link, header menus, country search, and source dots.
 */
import type { Page } from "@playwright/test";
import { expect, test, VIEWPORTS, waitForReactHydration } from "./harness/fixtures";

const DESKTOP = VIEWPORTS.find((viewport) => viewport.name === "desktop")!;

test.use({ viewport: { width: DESKTOP.width, height: DESKTOP.height } });

/** Development says it in words, production by React error number. */
const hydrationErrors = (messages: string[]) =>
  messages.filter((message) =>
    /hydrat|did(?:n't| not) match|React error #4(?:18|19|21|22|23|25)/i.test(message),
  );

for (const route of ["/", "/methodology", "/glossary", "/about", "/governance-evidence"]) {
  test(`${route} hydrates cleanly with reduced motion on`, async ({ page, errors }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route, { waitUntil: "networkidle" });
    expect(hydrationErrors(errors.all())).toEqual([]);
  });
}

test("numbers and dates hydrate in another locale and time zone", async ({ browser }) => {
  const context = await browser.newContext({
    locale: "de-DE",
    timezoneId: "America/Los_Angeles",
  });
  const page = await context.newPage();
  const messages: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") messages.push(message.text());
  });
  page.on("pageerror", (error) => messages.push(error.message));
  for (const route of ["/parties", "/civica-index/pulse-changelog"]) {
    await page.goto(route, { waitUntil: "networkidle" });
  }
  expect(hydrationErrors(messages)).toEqual([]);
  await context.close();
});

for (const saved of ["dark", null] as const) {
  test(`a dark-mode reader never sees the light page (${saved ? "saved choice" : "system setting"})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: saved ? "light" : "dark" });
    await page.addInitScript((theme) => {
      if (theme) localStorage.setItem("theme", theme);
      const seen: string[] = [];
      Object.assign(window, { __backgrounds: seen });
      const sample = () => {
        if (document.body) {
          const color = getComputedStyle(document.body).backgroundColor;
          if (seen.at(-1) !== color) seen.push(color);
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }, saved);
    await page.goto("/about", { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const backgrounds = await page.evaluate(
      () => (window as unknown as { __backgrounds: string[] }).__backgrounds,
    );
    expect(backgrounds).toHaveLength(1);
  });
}

test("the skip link is the first stop and leads past the header", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.locator("#main-content :focus")).toHaveCount(1);
});

test("Tab continues from the place the reader clicked", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  const paragraph = page.locator("#sources p").first();
  await paragraph.scrollIntoViewIfNeeded();
  await paragraph.click({ position: { x: 2, y: 2 } });
  await page.keyboard.press("Tab");
  const follows = await paragraph.evaluate(
    (element) =>
      element.contains(document.activeElement) ||
      Boolean(
        element.compareDocumentPosition(document.activeElement!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
  );
  expect(follows).toBe(true);
});

test("header menus open from the keyboard, toggle, and close on Escape", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  for (const name of ["Explore", "Governance Evidence menu", "Methodology menu"]) {
    const button = page.getByRole("button", { name, exact: true });
    await waitForReactHydration(button);
    await button.focus();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
  }

  // A menu opened by hover, with focus elsewhere, also answers to Escape.
  const methodology = page.getByRole("button", { name: "Methodology menu" });
  await page.getByRole("link", { name: "Methodology", exact: true }).first().hover();
  await expect(methodology).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(methodology).toHaveAttribute("aria-expanded", "false");
});

test("a full-menu link within the current page closes the menu and moves focus there", async ({
  page,
}) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  const trigger = page.getByRole("button", { name: "Open menu" });
  await waitForReactHydration(trigger);
  await trigger.click();
  const menu = page.getByRole("dialog", { name: "Main menu" });
  await menu.getByRole("link", { name: "Sources", exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.locator("#sources")).toBeFocused();
  await expect(page.locator("#sources")).toBeInViewport();
});

test.describe("country search", () => {
  const open = async (page: Page) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const field = page.getByRole("combobox", { name: "Search countries and areas" });
    await waitForReactHydration(field);
    await field.focus();
    return field;
  };

  test("announces the active result and leaves with one Tab", async ({ page }) => {
    const field = await open(page);
    await expect(field).not.toHaveAttribute("aria-controls");
    await field.fill("ger");
    const options = page.getByRole("option");
    await expect(options.first()).toBeVisible();

    for (const index of [0, 1]) {
      const id = await field.getAttribute("aria-activedescendant");
      expect(id).toBe(await options.nth(index).getAttribute("id"));
      await expect(options.nth(index)).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("ArrowDown");
    }

    await page.keyboard.press("Tab");
    await expect(options).toHaveCount(0);
    await expect(field).not.toBeFocused();
  });

  test("says when nothing matches, and Escape keeps the typed text", async ({ page }) => {
    const field = await open(page);
    await field.fill("zzzz");
    await expect(page.getByRole("status")).toHaveText("No country matches");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(field).toHaveValue("zzzz");
    await expect(field).toBeFocused();
  });

  test("Escape in the full menu closes the results before the menu", async ({ page }) => {
    await page.goto("/about", { waitUntil: "networkidle" });
    const trigger = page.getByRole("button", { name: "Open menu" });
    await waitForReactHydration(trigger);
    await trigger.click();
    const menu = page.getByRole("dialog", { name: "Main menu" });
    await menu.getByRole("combobox").fill("fra");
    await expect(menu.getByRole("option").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu.getByRole("option")).toHaveCount(0);
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  });
});

test("source dots in one section share a tab stop and answer to arrow keys", async ({ page }) => {
  await page.goto("/design-system", { waitUntil: "networkidle" });
  const dots = page.locator(".source-dot[tabindex]");
  const total = await dots.count();
  expect(total).toBeGreaterThan(3);

  const stops = page.locator('.source-dot[tabindex="0"]');
  await expect.poll(() => stops.count()).toBeLessThan(total);

  const first = stops.first();
  await first.focus();
  await expect(first).toHaveAccessibleName(/Source: .*rights: /);
  await expect(first).toHaveAccessibleDescription(/Arrow keys move between/);

  // Every dot is reachable: walk to the end, naming each one on the way.
  const visited = new Set<string | null>();
  for (let step = 0; step < total; step += 1) {
    const dot = page.locator(".source-dot:focus");
    await expect(dot).toHaveAccessibleName(/^Source: /);
    visited.add(await dot.evaluate((element) => {
      const all = [...document.querySelectorAll(".source-dot[tabindex]")];
      return String(all.indexOf(element));
    }));
    await page.keyboard.press("ArrowRight");
  }
  const inFirstGroup = await first.evaluate((element) => {
    const selector = "table, section, aside, [data-source-dot-group]";
    const group = element.closest(selector);
    return [...document.querySelectorAll(".source-dot[tabindex]")].filter(
      (dot) => dot.closest(selector) === group,
    ).length;
  });
  expect(visited.size).toBe(inFirstGroup);

  // Leaving and coming back returns to the dot the reader was on.
  const last = await page.locator(".source-dot:focus").elementHandle();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  expect(await last!.evaluate((element) => element === document.activeElement)).toBe(true);
});

test("without JavaScript every source dot stays a tab stop", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/design-system");
  await expect(page.locator('.source-dot[tabindex="-1"]')).toHaveCount(0);
  await context.close();
});

test("a wide table is a named region that scrolls with the arrow keys", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/policies", { waitUntil: "networkidle" });
  const region = page.locator('.editorial-table-scroll[role="region"]').first();
  await expect(region).toHaveAccessibleName(/\w/);
  await region.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test("Shift+Tab never leaves the focused item under the sticky header", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  await page.locator(".site-footer a").first().focus();
  for (let step = 0; step < 25; step += 1) {
    await page.keyboard.press("Shift+Tab");
    const covered = await page.evaluate(() => {
      const element = document.activeElement!;
      const header = document.querySelector("#site-header")!;
      if (header.contains(element) || element === document.body) return false;
      return element.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom;
    });
    expect(covered, `step ${step}`).toBe(false);
  }
});
