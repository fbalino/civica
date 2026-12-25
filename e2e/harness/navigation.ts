import type { Page } from "@playwright/test";

/** The header's one menu with no page of its own, on a wide screen. */
export function moreMenu(page: Page) {
  return {
    button: page.getByRole("button", { name: "More", exact: true }),
    panel: page.getByRole("group", { name: "More pages" }),
  };
}

/** The menu that replaces the header's links on a phone. */
export function phoneMenu(page: Page) {
  return {
    button: page.getByRole("button", { name: "Menu", exact: true }),
    panel: page.locator("#site-menu"),
  };
}
