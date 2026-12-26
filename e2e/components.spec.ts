import type { Page } from "@playwright/test";

import { chooseCountry } from "./harness/country-search";
import { partPath } from "./harness/design-system";
import { expect, setTheme, test, waitForReactHydration } from "./harness/fixtures";

/**
 * What the shared controls do in a browser: focus, keys, closing, and where
 * things stand. They are used where /design-system shows them, so this needs no
 * database. What they render is covered by the unit tests beside them.
 */
const entry = (page: Page, name: string) => page.locator(`article#${name}`);
const open = async (page: Page, name: string) => {
  await page.goto(partPath(name));
  return entry(page, name);
};
const PHONE = { width: 390, height: 844 };

test.describe("Popover", () => {
  test.beforeEach(({ page }) => open(page, "Popover").then(() => undefined));

  const card = (page: Page) => page.getByRole("dialog", { name: "Where this figure comes from" });

  test("a key opens it, Tab goes through it and on, and Escape gives the focus back", async ({ page }) => {
    const triggers = entry(page, "Popover").getByRole("button");
    await waitForReactHydration(triggers.first());
    await triggers.first().press("Enter");
    await expect(card(page)).toBeFocused();
    await expect(triggers.first()).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "How Civica chooses a source" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(card(page)).toHaveCount(0);
    await expect(triggers.first()).toBeFocused();

    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Tab");
    await expect(card(page)).toHaveCount(0);
    await expect(triggers.nth(1)).toBeFocused();
  });

  test("a resting pointer opens it, leaving closes it, and a click keeps it", async ({ page }) => {
    const trigger = entry(page, "Popover").getByRole("button", { name: "Rest here, or press" });
    await waitForReactHydration(trigger);
    await trigger.hover();
    await page.mouse.move(1, 1, { steps: 3 });
    await page.waitForTimeout(350);
    await expect(card(page)).toHaveCount(0);

    await trigger.hover();
    await expect(card(page)).toBeVisible();
    await card(page).hover();
    await page.waitForTimeout(350);
    await expect(card(page)).toBeVisible();
    await page.mouse.move(1, 1, { steps: 3 });
    await expect(card(page)).toHaveCount(0);

    await trigger.click();
    await page.mouse.move(1, 1, { steps: 3 });
    await page.waitForTimeout(350);
    await expect(card(page)).toBeVisible();
    await page.mouse.click(1, 1);
    await expect(card(page)).toHaveCount(0);
  });

  test("it stays whole inside the window and off its trigger", async ({ page }) => {
    const trigger = entry(page, "Popover").getByRole("button", { name: "A long card" });
    await waitForReactHydration(trigger);
    await trigger.click();
    const [opened, pressed] = [await card(page).boundingBox(), await trigger.boundingBox()];
    const window = page.viewportSize()!;
    expect(opened!.y).toBeGreaterThanOrEqual(0);
    expect(opened!.y + opened!.height).toBeLessThanOrEqual(window.height);
    expect(opened!.x + opened!.width <= pressed!.x || opened!.x >= pressed!.x + pressed!.width || opened!.y >= pressed!.y + pressed!.height || opened!.y + opened!.height <= pressed!.y).toBe(true);
  });

  test("on a phone it is a sheet", async ({ page }) => {
    await page.setViewportSize(PHONE);
    const trigger = entry(page, "Popover").getByRole("button", { name: "Press", exact: true });
    await waitForReactHydration(trigger);
    await trigger.click();
    await expect(card(page)).toBeVisible();
    expect(await card(page).evaluate((dialog) => dialog.matches(":modal"))).toBe(true);
    await page.getByRole("button", { name: "Done" }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});

test("a Sheet holds the focus, gives Escape to a card inside it first, and returns the focus", async ({ page }) => {
  const opener = (await open(page, "Sheet")).getByRole("button", { name: "Open end" });
  await waitForReactHydration(opener);
  await opener.click();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  await expect(sheet.getByRole("button", { name: "Close" })).toBeFocused();
  await sheet.getByRole("button", { name: "Press" }).press("Enter");
  const card = sheet.getByRole("dialog", { name: "Where this figure comes from" });
  await expect(card).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test.describe("AskCivica", () => {
  /** Answers in small pieces, as the route does. Nothing reaches the server, let alone the model. */
  const reply = (page: Page, answer: { text?: string; status?: number; type?: string; hold?: boolean }) =>
    page.evaluate(({ text = "", status = 200, type = "text/plain; charset=utf-8", hold = false }) => {
      const real = window.fetch;
      window.fetch = (input, init) => {
        if (!String(input).includes("/api/chat")) return real(input, init);
        const pieces = text.match(/[\s\S]{1,12}/g) ?? [];
        const body = new ReadableStream({
          async start(controller) {
            for (const [at, piece] of pieces.entries()) {
              if (hold && at === 1) await new Promise((release) => window.addEventListener("test:go-on", release, { once: true }));
              controller.enqueue(new TextEncoder().encode(piece));
            }
            controller.close();
          },
        });
        return Promise.resolve(new Response(body, { status, headers: { "Content-Type": type } }));
      };
    }, answer);
  const ANSWER = "The **capital** is Montevideo.\n\nSources: [Wikidata](https://civicaatlas.org/country/uruguay#cite)";

  test.beforeEach(async ({ page }) => {
    await page.route("**/api/chat", (route) => route.abort());
    await open(page, "AskCivica");
  });
  const opener = (page: Page) => page.getByRole("button", { name: "Ask about Uruguay" });
  const sheet = (page: Page) => page.getByRole("dialog", { name: "Ask Civica AI about Uruguay" });
  const field = (page: Page) => sheet(page).getByRole("textbox", { name: "Your question" });
  const start = async (page: Page) => {
    await waitForReactHydration(opener(page));
    await opener(page).press("Enter");
    await expect(field(page)).toBeFocused();
  };

  test("the keyboard asks, keeps the field while the answer arrives, asks again, and leaves", async ({ page }) => {
    await start(page);
    await reply(page, { text: ANSWER, hold: true });
    await page.keyboard.type("What is the capital?");
    await page.keyboard.press("Enter");
    const log = sheet(page).getByRole("log", { name: "Conversation" });
    await expect(sheet(page).getByText(/^The \W*capita/)).toBeVisible();
    await expect(log.getByText("Montevideo")).toHaveCount(0);
    await page.keyboard.type("And the currency?");
    await page.evaluate(() => window.dispatchEvent(new Event("test:go-on")));
    // Whole answers only: what joins the log is read out.
    await expect(log.getByText("Montevideo")).toBeVisible();
    await expect(log.getByRole("link", { name: "Wikidata" })).toHaveAttribute("href", "/country/uruguay#cite");
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue("And the currency?");

    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(opener(page)).toBeFocused();
  });

  test("the conversation is kept, and never opens by itself", async ({ page }) => {
    await start(page);
    await reply(page, { text: ANSWER });
    await field(page).fill("What is the capital?");
    await page.keyboard.press("Enter");
    await expect(sheet(page).getByRole("log").getByText("Montevideo")).toBeVisible();

    await page.reload();
    await waitForReactHydration(opener(page));
    await page.waitForTimeout(300);
    await expect(sheet(page)).toHaveCount(0);
    await opener(page).click();
    await expect(sheet(page).getByRole("log").getByText("Montevideo")).toBeVisible();

    await sheet(page).getByRole("button", { name: "Clear it" }).click();
    await expect(sheet(page).getByRole("status")).toHaveText("The conversation was cleared.");
    await expect(field(page)).toBeFocused();
    await sheet(page).getByRole("button", { name: "Bring it back" }).click();
    await expect(sheet(page).getByText("Montevideo")).toBeVisible();
  });

  test("a question another button brings is sent once, or waits in the field", async ({ page }) => {
    await waitForReactHydration(opener(page));
    await reply(page, { text: ANSWER, hold: true });
    const bring = (question: string, autoSend: boolean) =>
      page.evaluate((detail) => window.dispatchEvent(new CustomEvent("civica:ask", { detail })), { question, autoSend });
    await bring("What is the capital?", true);
    await expect(sheet(page).getByText(/^The \W*capita/)).toBeVisible();
    await bring("And the currency?", true);
    await expect(field(page)).toHaveValue("And the currency?");
    await page.evaluate(() => window.dispatchEvent(new Event("test:go-on")));
    await expect(sheet(page).getByRole("log").getByText("Montevideo")).toBeVisible();
    await expect(sheet(page).getByRole("log").getByText("You", { exact: true })).toHaveCount(1);
    await bring("How large is the economy?", false);
    await expect(field(page)).toHaveValue("How large is the economy?");
  });

  test("a refusal is said in the server's own words, and the question can be asked again", async ({ page }) => {
    await start(page);
    await reply(page, { status: 429, type: "application/json", text: JSON.stringify({ error: "Hourly chat limit reached. Please try again later.", code: "RATE_LIMITED" }) });
    await field(page).fill("What is the capital?");
    await page.keyboard.press("Enter");
    await expect(sheet(page).getByRole("alert")).toContainText("Hourly chat limit reached. Please try again later.");
    await reply(page, { text: ANSWER });
    await sheet(page).getByRole("button", { name: "Ask again" }).click();
    await expect(sheet(page).getByRole("log").getByText("Montevideo")).toBeVisible();
    await expect(sheet(page).getByRole("alert")).toHaveCount(0);
    await expect(sheet(page).getByText("What is the capital?")).toHaveCount(1);
  });
});

test("a Tooltip describes the control inside it and makes a bare mark a stop", async ({ page }) => {
  await open(page, "Tooltip");
  const [control, mark] = [entry(page, "Tooltip").getByRole("button"), entry(page, "Tooltip").getByRole("img")];
  await waitForReactHydration(control);
  await control.focus();
  await expect(control).toHaveAccessibleDescription("Opens above, or below when there is no room.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(mark).toBeFocused();
  await expect(mark).toHaveAccessibleDescription("The mark becomes a stop for the keyboard.");
});

test("a table orders its rows, keeps gaps last, and gives back the columns that left", async ({ page }) => {
  await open(page, "DataTable");
  const table = entry(page, "DataTable").getByRole("table", { name: "Four invented countries" });
  const names = () => table.locator("tbody th").allTextContents();
  const people = table.getByRole("button", { name: "People" });
  await waitForReactHydration(people);
  expect((await names())[0]).toBe("Dellmark");
  await people.click();
  expect(await names()).toEqual(["Brask", "Arvenia", "Dellmark", "Republic of the Eastern Corran Islands"]);
  await expect(table.getByRole("columnheader", { name: "People" })).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("row", { name: "Eastern Corran" })).toContainText("Not observed");

  const narrow = entry(page, "DataTable").locator(".table-frame").nth(1);
  await expect(narrow.getByRole("columnheader", { name: "Capital" })).toHaveCount(0);
  await narrow.getByRole("checkbox", { name: "Show every column" }).check();
  await expect(narrow.getByRole("columnheader", { name: "Capital" })).toBeVisible();
  const area = narrow.getByRole("region");
  await area.evaluate((element) => (element.scrollLeft = 200));
  const [name, edge] = [await narrow.locator("tbody th").first().boundingBox(), await area.boundingBox()];
  expect(Math.abs(name!.x - edge!.x)).toBeLessThan(2);
});

test("a search over a table brings a country to the first row, from out of sight too, and lets it go", async ({ page }) => {
  await open(page, "DataTable");
  const field = "Find a country: Invented countries to look through";
  const search = entry(page, "DataTable").getByRole("combobox", { name: field });
  const table = page.getByRole("table", { name: "Invented countries to look through" });
  const first = table.locator("tbody tr").first();
  await waitForReactHydration(search);
  await expect(table.getByRole("row", { name: /Brask/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Eastern Corran/ })).toBeHidden();
  await chooseCountry(entry(page, "DataTable"), field, "Eastern Corran");
  await expect(first).toContainText("Republic of the Eastern Corran Islands");
  await expect(first).toBeVisible();
  await expect(first).toHaveAttribute("aria-current", "true");
  // Another order leaves it where the reader put it.
  await table.getByRole("button", { name: "Area" }).click();
  await expect(first).toContainText("Republic of the Eastern Corran Islands");
  await entry(page, "DataTable").getByRole("button", { name: "Clear Republic of the Eastern Corran Islands" }).click();
  await expect(first).toContainText("Arvenia");
  await expect(search).toBeFocused();
});

test("a search near the end of the window opens its list upwards, whole and in sight", async ({ page }) => {
  const search = (await open(page, "CountrySearchCombobox")).getByRole("combobox").first();
  await waitForReactHydration(search);
  for (const [block, above] of [["start", false], ["end", true]] as const) {
    await search.fill("");
    await search.evaluate((field, at) => field.scrollIntoView({ block: at }), block);
    await search.fill("u");
    const list = (await page.getByRole("listbox", { name: "Country results" }).boundingBox())!;
    const field = (await search.boundingBox())!;
    expect(list.y < field.y, block).toBe(above);
    expect(list.y, block).toBeGreaterThanOrEqual(0);
    expect(list.y + list.height, block).toBeLessThanOrEqual(page.viewportSize()!.height);
  }
});

test("one choice of a few moves with the arrow keys, and tabs show their panel", async ({ page }) => {
  await open(page, "SegmentedControl");
  const views = entry(page, "SegmentedControl").getByRole("radiogroup", { name: "Arrange by" });
  await waitForReactHydration(views.getByRole("radio").first());
  await views.getByRole("radio", { name: "Map" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(views.getByRole("radio", { name: "List" })).toBeChecked();

  const tabs = entry(page, "Tabs");
  await tabs.getByRole("tab", { name: "Party lists" }).focus();
  await page.keyboard.press("End");
  await expect(tabs.getByRole("tab", { name: "Mixed" })).toBeFocused();
  await expect(tabs.getByRole("tabpanel")).toHaveText("Some seats from districts, some from lists.");
});

test("a field is named by its label and described by its hint or its error", async ({ page }) => {
  const field = await open(page, "TextField");
  await expect(field.getByRole("textbox", { name: "Link to the source" })).toHaveAccessibleDescription("The page where the publisher prints the figure.");
  const email = field.getByRole("textbox", { name: "Email (required)" });
  await expect(email).toHaveAccessibleDescription(/^Write the whole address/);
  await expect(email).toHaveAttribute("aria-invalid", "true");
});

test("without scripts every view of Tabs is on show, and columns still come back", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await open(page, "Tabs");
  await expect(entry(page, "Tabs").getByText("Some seats from districts, some from lists.")).toBeVisible();
  await open(page, "DataTable");
  const narrow = entry(page, "DataTable").locator(".table-frame").nth(1);
  await narrow.getByRole("checkbox").check();
  await expect(narrow.getByRole("columnheader", { name: "Capital" })).toBeVisible();
  await context.close();
});

test.describe("Print", () => {
  /** What paper gets: the page's ground, a country's name on it, and the body's text. */
  const printed = async (page: Page, theme: "light" | "dark") => {
    await setTheme(page, theme);
    await page.emulateMedia({ media: "print", colorScheme: theme });
    return page.evaluate(() => {
      const color = (selector: string, property: "color" | "backgroundColor") => getComputedStyle(document.querySelector(selector)!)[property];
      return {
        ground: color("body", "backgroundColor"),
        text: color("body", "color"),
        name: color(".country-band__name > :first-child", "color"),
      };
    });
  };

  test("a page printed from the dark theme takes the light values, the country's name too", async ({ page }) => {
    await open(page, "CountryBand");
    await waitForReactHydration(page.getByRole("button", { name: /Switch to (dark|light) mode/ }));
    const light = await printed(page, "light");
    await page.emulateMedia({ media: "screen" });
    const dark = await printed(page, "dark");
    expect(dark).toEqual(light);
    expect(light.name).not.toBe(light.ground);
  });

  test("a picture and caption with a dark version print the light one", async ({ page }) => {
    const card = await open(page, "Plate");
    await waitForReactHydration(page.getByRole("button", { name: /Switch to (dark|light) mode/ }));
    await setTheme(page, "dark");
    await page.emulateMedia({ media: "print", colorScheme: "dark" });
    const picture = card.locator(".civica-themed-image").first();
    expect(await picture.evaluate((element) => getComputedStyle(element).backgroundImage)).not.toContain("-dark");
    await expect(card.locator(".theme-dark-only").first()).toBeHidden();
    await expect(card.locator(".theme-light-only").first()).toBeVisible();
  });
});
