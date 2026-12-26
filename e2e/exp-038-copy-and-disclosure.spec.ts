import {
  needsRecords,
  expect,
  measureHorizontalOverflow,
  setTheme,
  test,
  type Theme,
  waitForReactHydration,
} from "./harness/fixtures";

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844 },
] as const) {
  for (const theme of ["light", "dark"] as const satisfies Theme[]) {
    test(`approved home copy and disclosure render — ${viewport.name}/${theme}`, async ({
      page,
      errors,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      await page.goto("/", { waitUntil: "domcontentloaded" });
      await setTheme(page, theme);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "How every country is governed",
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", {
          name: "What the atlas holds",
        }),
      ).toBeVisible();
      await expect(page.getByText("Independent and nonpartisan")).toBeVisible();
      expect((await measureHorizontalOverflow(page)).overflow).toBeLessThanOrEqual(
        1,
      );

      await page.goto("/about#project-disclosure", {
        waitUntil: "domcontentloaded",
      });
      await setTheme(page, theme);
      const disclosure = page.locator("#project-disclosure");
      await expect(disclosure).toBeVisible();
      await expect(
        disclosure.getByRole("heading", {
          name: "Project funding and independence",
        }),
      ).toBeVisible();
      await expect(
        disclosure.getByText(
          "Civica Atlas is personally funded by Fernando Baliño.",
          { exact: false },
        ),
      ).toBeVisible();
      await expect(
        disclosure.getByText("No outside funder or sponsor exists.", {
          exact: false,
        }),
      ).toBeVisible();
      await expect(
        disclosure.getByText("no donated or discounted services", {
          exact: false,
        }),
      ).toBeVisible();
      await expect(
        disclosure.getByText(
          "Fernando has confirmed no relevant outside affiliations or interests.",
          { exact: false },
        ),
      ).toBeVisible();
      await expect(
        disclosure.locator("dt [id^='project-disclosure-']"),
      ).toHaveCount(6);
      await expect(
        disclosure.getByRole("link", { name: "machine-readable disclosure" }),
      ).toHaveAttribute(
        "href",
        "https://github.com/fbalino/civica/blob/main/data/research/project-disclosure-v2.json",
      );
      await expect(
        disclosure.getByRole("link", { name: "report a correction" }),
      ).toHaveAttribute("href", "/report-data-issue");
      expect((await measureHorizontalOverflow(page)).overflow).toBeLessThanOrEqual(
        1,
      );
      expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual(
        [],
      );
    });
  }
}

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844 },
] as const) {
  test(`approved reader copy renders across affected routes — ${viewport.name}`, async ({
    page,
    errors,
  }) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });

    await page.goto("/methodology", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByText(
        "New to Civica’s data methods? Start with the plain-English overview.",
        { exact: false },
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "How Civica chooses among publishers, records disputes, keeps forecasts apart from measurements and preserves figures that cover a different scope.",
        { exact: false },
      ),
    ).toBeVisible();

    await page.goto("/licensing", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByText(
        "A citation or public page does not by itself grant reuse permission.",
        { exact: false },
      ),
    ).toBeVisible();

    await page.goto("/contact", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Contact the editors" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Fernando Baliño reviews submissions manually.",
        { exact: false },
      ),
    ).toBeVisible();

    await page.goto("/about/advisory-board/apply", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText(
        "Submission does not confer membership, a review role, or endorsement.",
        { exact: false },
      ),
    ).toBeVisible();

    expect((await measureHorizontalOverflow(page)).overflow).toBeLessThanOrEqual(
      1,
    );
    expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
  });
}

test("correction routes use the dedicated intake while contact and GitHub remain available", async ({
  page,
  errors,
}) => {
  await page.route("**/api/contact", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/about#project-disclosure", {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("link", { name: "machine-readable disclosure" }),
  ).toHaveAttribute(
    "href",
    "https://github.com/fbalino/civica/blob/main/data/research/project-disclosure-v2.json",
  );
  await expect(
    page.getByRole("link", { name: "report a correction" }),
  ).toHaveAttribute("href", "/report-data-issue");

  await page.goto("/report-data-issue", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Report a data issue", level: 1 }),
  ).toBeVisible();
  await page.goto("/contact", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Contact the editors" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open a ticket on GitHub" }),
  ).toHaveAttribute("href", "https://github.com/fbalino/civica/issues");
  const otherCategory = page.getByRole("radio", { name: "Other" });
  await waitForReactHydration(otherCategory);
  await otherCategory.check();
  await expect(otherCategory).toBeChecked();

  const nameInput = page.getByLabel(/^Name/);
  const emailInput = page.getByLabel(/^Email/);
  const messageInput = page.getByLabel(/^Message/);
  await nameInput.fill("Browser check");
  await emailInput.fill("browser-check@example.com");
  await messageInput.fill("Reader correction-routing check.");
  await expect(nameInput).toHaveValue("Browser check");
  await expect(emailInput).toHaveValue("browser-check@example.com");
  await expect(messageInput).toHaveValue("Reader correction-routing check.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByRole("link", { name: "report form", exact: true }),
  ).toHaveAttribute("href", "/report-data-issue");

  expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
});

test("a country's evidence says its release was put together later, and its error report names a record", async ({ page, errors }) => {
  needsRecords();
  await page.goto("/governance-evidence/andorra", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "About this release" }).click();
  await expect(
    page.getByRole("dialog", { name: "About this release" }).getByText(
      "not retained. This release was assembled later from harmonized publisher series and is not an as-published 2024 snapshot",
      { exact: false },
    ),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/country/andorra/constitution", { waitUntil: "domcontentloaded" });
  await expect(page.locator("main")).toBeVisible();
  await page.goto("/report-data-issue", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("group", { name: "Exact published record" })).toBeVisible();
  expect(errors.hardFailures(), errors.hardFailures().join("\n")).toEqual([]);
});
