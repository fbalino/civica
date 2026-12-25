/** QA-016 — supported browsers and documented reader degradation paths. */
import { expect, test, waitForReactHydration } from "./harness/fixtures";
import { moreMenu } from "./harness/navigation";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

function requireControlledFixtureDatabase(projectName: string): void {
  test.skip(
    projectName !== "chromium",
    "Controlled failure fixtures run once in Chromium; all support profiles run critical reader journeys.",
  );
  test.skip(
    process.env.E2E_PERFORMANCE_FIXTURE_DB !== "1",
    "This controlled reader fixture needs the read-only database environment.",
  );
}

test.describe("QA-016 — supported browsers and graceful degradation", () => {
  test("critical reader journey renders and navigation stays operable", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1").first()).toBeVisible();

    const { button, panel } = moreMenu(page);
    await waitForReactHydration(button);
    await button.click();
    await expect(panel.getByRole("link", { name: "Leaders" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");

    await page.goto("/accessibility", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Reader journeys and graceful fallback" }),
    ).toBeVisible();

    await page.goto("/blog/governing-the-very-small", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("h1").first()).toBeVisible();
  });

  test("reader content remains visible when JavaScript is disabled", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    try {
      await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
      await expect(page.locator("h1").first()).toBeVisible();
      await page.goto(`${BASE_URL}/blog/governing-the-very-small`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.locator("main")).toBeVisible();
      await expect(page.locator("h1").first()).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("Atlas retains local geometry and a table alternative when every other host fails", async ({
    page,
  }, testInfo) => {
    requireControlledFixtureDatabase(testInfo.project.name);
    // The map's shapes ship with the site, so nothing it needs is elsewhere.
    await page.route(
      (url) => url.hostname !== "localhost" && url.hostname !== "127.0.0.1" && url.origin !== process.env.E2E_BASE_URL,
      (route) => route.abort("failed"),
    );
    await page.goto("/atlas", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".world-svg use[data-place]").first()).toBeVisible();
    await expect(
      page.locator("#atlas-map").getByText("Show this chart as a table"),
    ).toBeVisible();
  });

  test("country map failure exposes a visible status instead of a blank canvas", async ({
    page,
  }, testInfo) => {
    requireControlledFixtureDatabase(testInfo.project.name);
    await page.addInitScript(() => {
      Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
        configurable: true,
        value: () => null,
      });
    });
    await page.goto("/country/switzerland", { waitUntil: "domcontentloaded" });
    const openMap = page.getByRole("button", { name: "Explore the interactive map of Switzerland" });
    await waitForReactHydration(openMap);
    await openMap.click();
    await expect(page.locator(".country-map-unavailable")).toBeVisible();
  });

  test("failed leader portraits retain the named monogram fallback", async ({
    page,
  }, testInfo) => {
    requireControlledFixtureDatabase(testInfo.project.name);
    let blocked = 0;
    await page.route("**://commons.wikimedia.org/**", async (route) => {
      blocked += 1;
      await route.abort("failed");
    });
    await page.goto("/country/switzerland/civica-data", {
      waitUntil: "domcontentloaded",
    });
    const portrait = page.locator(".lead-avatar-photo").first();
    await expect(portrait).toBeVisible();
    await portrait.scrollIntoViewIfNeeded();
    await expect.poll(() => blocked).toBeGreaterThan(0);
    await expect(page.locator(".lead-avatar-monogram").first()).toBeVisible();
  });

  test("Ask Civica provider failure keeps the reader in a safe local state", async ({
    page,
  }, testInfo) => {
    requireControlledFixtureDatabase(testInfo.project.name);
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "text/plain; charset=utf-8",
        body: "Ask Civica is temporarily unavailable. Please try again shortly.",
      });
    });
    await page.goto("/country/switzerland/civica-data", {
      waitUntil: "domcontentloaded",
    });
    const launcher = page.getByRole("button", { name: "Ask Civica AI about Switzerland" });
    await waitForReactHydration(launcher);
    await launcher.click();
    const sheet = page.getByRole("dialog", { name: "Ask Civica AI about Switzerland" });
    await sheet.getByRole("textbox", { name: "Your question" }).fill("What is the capital?");
    await sheet.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(
      sheet.getByText("Ask Civica is temporarily unavailable. Please try again shortly."),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(launcher).toBeFocused();
    await expect(page.locator("main")).toBeVisible();
  });
});
