/**
 * Shared-shell behaviour that every page inherits: theme before paint, stable
 * hydration, the skip link, header menus, country search, and source dots.
 */
import type { Locator, Page } from "@playwright/test";
import { EXPLORE_NAV_ITEMS } from "../src/components/exploreNavItems";
import { expect, test, VIEWPORTS, waitForReactHydration, needsRecords } from "./harness/fixtures";
import { moreMenu, phoneMenu } from "./harness/navigation";

const DESKTOP = VIEWPORTS.find((viewport) => viewport.name === "desktop")!;

test.use({ viewport: { width: DESKTOP.width, height: DESKTOP.height } });

/** Development says it in words, production by React error number. */
const hydrationErrors = (messages: string[]) =>
  messages.filter((message) =>
    /hydrat|did(?:n't| not) match|React error #4(?:18|19|21|22|23|25)/i.test(message),
  );

/**
 * Opens a page and waits for its content to hydrate. Some pages prefetch a long
 * page whose response stays open, so they never reach "networkidle".
 */
async function openHydrated(page: Page, route: string) {
  await page.goto(route);
  // A page with no records may have no control of its own; the footer always does.
  const controls = page.locator("#main-content :is(a, button)");
  await waitForReactHydration(((await controls.count()) > 0 ? controls : page.locator(".site-footer a")).last());
  // React reports a mismatch just after it commits the replacement.
  await page.waitForTimeout(500);
}

for (const route of ["/", "/methodology", "/glossary", "/about", "/governance-evidence"]) {
  test(`${route} hydrates cleanly with reduced motion on`, async ({ page, errors }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route, { waitUntil: "networkidle" });
    expect(hydrationErrors(errors.all())).toEqual([]);
  });
}

// Two zones on opposite sides of UTC, so at least one differs from the server's
// whatever zone this runs in. A reader who shares the server's zone hides the bug.
for (const reader of [
  { locale: "de-DE", timezoneId: "America/Los_Angeles" },
  { locale: "en-US", timezoneId: "Asia/Tokyo" },
]) {
  test(`numbers and dates hydrate for a ${reader.locale} reader in ${reader.timezoneId}`, async ({
    browser,
  }) => {
    const context = await browser.newContext(reader);
    const page = await context.newPage();
    const messages: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") messages.push(message.text());
    });
    page.on("pageerror", (error) => messages.push(error.message));
    for (const route of [
      "/parties",
      "/civica-index/pulse-changelog",
      "/country/methodology/reconciliation/disputes",
      "/country/methodology/reconciliation/disputes?status=resolved",
    ]) {
      await openHydrated(page, route);
      expect(hydrationErrors(messages), route).toEqual([]);
    }
    await context.close();
  });
}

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
  for (const name of ["More", "Evidence menu", "Methodology menu"]) {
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

test("without scripts every page the menus lead to is still linked", async ({ browser }) => {
  for (const viewport of [{ width: DESKTOP.width, height: DESKTOP.height }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport });
    const page = await context.newPage();
    await page.goto(`${process.env.E2E_BASE_URL ?? "http://localhost:3000"}/about`);
    await expect(page.locator(".site-nav button:visible")).toHaveCount(0);
    await page.locator(".site-nav").getByRole("link", { name: "More" }).click();
    for (const { href, label } of EXPLORE_NAV_ITEMS) {
      const link = page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: label, exact: true });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toBeVisible();
    }
    await expect(page.locator(".site-footer")).toBeInViewport();
    await context.close();
  }
});

test("a press shows on a control that hover has already changed", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  const look = (control: Locator) => control.evaluate((element) => {
    const { backgroundColor, textDecorationLine, textDecorationThickness } = getComputedStyle(element);
    return [backgroundColor, textDecorationLine, textDecorationThickness].join(" ");
  });
  for (const control of [
    page.getByRole("button", { name: "Find a country" }),
    page.locator(".site-nav").getByRole("link", { name: "Atlas" }),
    page.locator("main .reader-sidebar-link").nth(2),
  ]) {
    await control.hover();
    await page.waitForTimeout(200);
    const hovered = await look(control);
    await page.mouse.down();
    await page.waitForTimeout(200);
    expect(await look(control)).not.toBe(hovered);
    // Let go elsewhere, so that nothing is followed.
    await page.mouse.move(2, 400);
    await page.mouse.up();
  }
});

test("a stray mouse movement leaves a menu open under a keyboard reader", async ({ page }) => {
  await page.goto("/about", { waitUntil: "networkidle" });
  for (const name of ["More", "Evidence menu", "Methodology menu"]) {
    const button = page.getByRole("button", { name, exact: true });
    await waitForReactHydration(button);
    await button.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    const link = page.locator(".nav-dropdown-menu a:focus");
    await expect(link).toHaveCount(1);
    await button.hover();
    await page.mouse.move(700, 700);
    await page.waitForTimeout(300); // longer than the menu's closing delay
    await expect(link).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  }

  // With no keyboard reader inside, leaving still closes it, clicked or not.
  const { button: more } = moreMenu(page);
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(700, 700);
  await expect(more).toHaveAttribute("aria-expanded", "false");
});

test("a phone-menu link to the page you are on closes the menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/about", { waitUntil: "networkidle" });
  const { button, panel } = phoneMenu(page);
  await waitForReactHydration(button);
  await button.click();
  await panel.getByRole("link", { name: "About", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("#main-content")).not.toHaveAttribute("inert");
});

test("Back does not open the phone menu again or lock the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/privacy", { waitUntil: "networkidle" });
  const { button, panel } = phoneMenu(page);
  await waitForReactHydration(button);
  await button.click();
  await panel.getByRole("link", { name: "Glossary", exact: true }).click();
  await page.waitForURL("**/glossary");
  await expect(panel).toHaveCount(0);
  await page.goBack();
  await page.waitForURL("**/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("#main-content")).not.toHaveAttribute("inert");
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
});

test("the page stays put behind the open phone menu", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 800 });
  await page.goto("/privacy", { waitUntil: "networkidle" });
  const { button, panel } = phoneMenu(page);
  await waitForReactHydration(button);
  await button.click();
  await expect(panel).toBeVisible();
  await page.mouse.move(300, 20);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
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

  test("Enter before the list has arrived opens the country once it does", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/jurisdiction-directory/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/about", { waitUntil: "networkidle" });
    const button = page.getByRole("button", { name: "Find a country" });
    await waitForReactHydration(button);
    await button.click();
    await page.locator("#site-search").getByRole("combobox").fill("uru");
    await page.keyboard.press("Enter");
    release();
    await page.waitForURL("**/country/uruguay");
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

  test("says when the list of countries cannot be loaded, and tries again", async ({ page }) => {
    let broken = true;
    await page.route(/jurisdiction-directory/, (route) => (broken ? route.abort() : route.continue()));
    await page.goto("/about", { waitUntil: "networkidle" });
    const button = page.getByRole("button", { name: "Find a country" });
    await waitForReactHydration(button);
    await button.click();
    const panel = page.locator("#site-search");
    await panel.getByRole("combobox").fill("uru");
    await page.keyboard.press("Enter");
    await expect(panel.getByRole("status")).toContainText("The list of countries could not be loaded.");
    broken = false;
    await panel.getByRole("button", { name: "Try again" }).click();
    await expect(panel.getByRole("option", { name: /Uruguay/ })).toBeVisible();
    await expect(panel.getByRole("combobox")).toBeFocused();
  });

  test("the header search closes when the focus goes on into the page", async ({ page }) => {
    await page.goto("/about", { waitUntil: "networkidle" });
    const button = page.getByRole("button", { name: "Find a country" });
    await waitForReactHydration(button);
    await button.press("Enter");
    const panel = page.locator("#site-search");
    await expect(panel.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(panel).toHaveCount(0);
    await expect(page.locator("body")).not.toBeFocused();
  });

  test("Escape in the header search closes the results before the panel", async ({ page }) => {
    await page.goto("/about", { waitUntil: "networkidle" });
    const button = page.getByRole("button", { name: "Find a country" });
    await waitForReactHydration(button);
    await button.click();
    const panel = page.locator("#site-search");
    await panel.getByRole("combobox").fill("fra");
    await expect(panel.getByRole("option").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel.getByRole("option")).toHaveCount(0);
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();
  });
});

test("source dots in one section share a tab stop and answer to arrow keys", async ({ page }) => {
  await page.goto("/design-system/sources", { waitUntil: "networkidle" });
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

test("source dots are one Tab away from the row or card the reader is on", async ({ page }) => {
  needsRecords();
  const nextStopIsIn = (container: string) =>
    page.evaluate((selector) => {
      const focused = document.activeElement!;
      return (
        focused.matches(".source-dot") &&
        focused.closest(selector) === [...document.querySelectorAll(selector)].at(-1)
      );
    }, container);

  await openHydrated(page, "/elections");
  const cards = page.locator(".vote-rows > li[data-source-dot-group]:visible");
  const hasCards = (await cards.count()) > 0;
  if (hasCards) {
    // The day opens the row, so its dot is the stop just before the country, and arrows reach the others.
    const row = cards.filter({ has: page.locator(".vote-rows__turnout .source-dot") }).last();
    await row.getByRole("link").first().focus();
    await page.keyboard.press("Shift+Tab");
    const inRow = (selector: string) => row.evaluate((element, inside) => element.contains(document.activeElement) && document.activeElement!.matches(inside), selector);
    expect(await inRow(".vote-rows__date .source-dot")).toBe(true);
    await page.keyboard.press("ArrowRight");
    expect(await inRow(".vote-rows__turnout .source-dot")).toBe(true);
  }

  await openHydrated(page, "/rankings");
  // The rows behind "Show more" are in the page, out of sight.
  const rows = page.locator("tbody tr:not([data-later]):has(.source-dot)");
  const hasRows = (await rows.count()) > 0;
  if (hasRows) {
    await rows.last().getByRole("link").first().focus();
    await page.keyboard.press("Tab");
    expect(await nextStopIsIn("tbody tr:not([data-later]):has(.source-dot)")).toBe(true);
    await expect(page.locator('table .source-dot[tabindex="0"]')).toHaveCount(1);
  }
  expect(hasCards || hasRows, "neither page lists a record").toBe(true);
});

test("without JavaScript every source dot stays a tab stop", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/design-system/sources");
  await expect(page.locator('.source-dot[tabindex="-1"]')).toHaveCount(0);
  await context.close();
});

test("a wide table is a named region that scrolls with the arrow keys", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/policies", { waitUntil: "networkidle" });
  const region = page.locator('.table-scroll[role="region"]').first();
  await expect(region).toHaveAccessibleName(/\w/);
  await region.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test("Shift+Tab never leaves the focused item under the docked strip", async ({ page }) => {
  await page.goto("/glossary", { waitUntil: "networkidle" });
  await page.locator(".site-footer a").first().focus();
  for (let step = 0; step < 25; step += 1) {
    await page.keyboard.press("Shift+Tab");
    const covered = await page.evaluate(() => {
      const element = document.activeElement!;
      const strip = document.querySelector(".section-nav")!;
      if (strip.contains(element) || element === document.body) return false;
      return element.getBoundingClientRect().top < strip.getBoundingClientRect().bottom;
    });
    expect(covered, `step ${step}`).toBe(false);
  }
});

test("anchors land below the strip docked at the top, at any width", async ({ page }) => {
  const longNames =
    "/compare?c=saint-vincent-and-the-grenadines&c=bosnia-and-herzegovina&c=sao-tome-and-principe";
  for (const { route, targets, link } of [
    { route: "/glossary", targets: ".glossary-term[id]", link: "E" },
    { route: longNames, targets: ".page-section[id]", link: "Conditions" },
  ]) {
    await openHydrated(page, route);
    const strip = page.locator(".section-nav");
    if ((await strip.count()) === 0) continue; // needs country records
    for (const width of [320, 390, 767, 768, 1023, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const gap = await page.evaluate((targetSelector) => {
        const all = document.querySelectorAll(targetSelector);
        const target = all[Math.floor(all.length / 2)];
        target.scrollIntoView();
        const docked = document.querySelector(".section-nav")!.getBoundingClientRect();
        return { top: docked.top, below: target.getBoundingClientRect().top - docked.bottom };
      }, targets);
      expect(gap.top, `${route} at ${width}px`).toBe(0);
      expect(gap.below, `${route} at ${width}px`).toBeGreaterThanOrEqual(0);

      // Following a link in the strip marks that link, not the section above it.
      const followed = strip.getByRole("link", { name: link, exact: true });
      await followed.click();
      await expect(followed, `${route} at ${width}px`).toHaveAttribute("aria-current", "location");
    }
  }
});

test("party names stay readable in a column of any width", async ({ page }) => {
  needsRecords();
  // Compare puts the parties of two or three chambers side by side.
  await openHydrated(page, "/compare?c=uruguay&c=france");
  const browser = page.locator(".seat-chart").first();
  await expect(browser).toBeVisible();
  for (const width of [168, 224, 373, 568, 1100]) {
    const result = await browser.evaluate((element, columnWidth) => {
      (element as HTMLElement).style.width = `${columnWidth}px`;
      const right = element.getBoundingClientRect().right;
      return {
        narrowestName: Math.min(
          // The line that counts the later parties shows only on a phone.
          ...[...element.querySelectorAll(".seat-list > li > span:nth-child(2)")]
            .filter((name) => name.checkVisibility())
            .map((name) => name.getBoundingClientRect().width),
        ),
        overflow: Math.max(
          ...[...element.querySelectorAll("*")].map(
            (child) => child.getBoundingClientRect().right - right,
          ),
        ),
      };
    }, width);
    expect(result.narrowestName, `name at ${width}px`).toBeGreaterThan(64);
    expect(result.overflow, `overflow at ${width}px`).toBeLessThanOrEqual(1);
  }
});
