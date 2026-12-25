import type { Locator, Page } from "@playwright/test";

/** Chooses a country in a search on the page, by the name of its field. */
export async function chooseCountry(scope: Page | Locator, field: string, country: string) {
  const search = scope.getByRole("combobox", { name: field });
  await search.click();
  await search.fill(country);
  await scope.getByRole("option", { name: new RegExp(country) }).first().click();
}
