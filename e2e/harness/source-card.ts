import { expect, type Locator } from "@playwright/test";

/**
 * Waits until a figure answers a press. Before the page's scripts are ready it
 * is a plain link to the methodology, by design, so a test that presses too
 * early leaves the page. React marks an element before it listens to it; only
 * the answer itself is proof.
 */
export async function whenFigureAnswers(figure: Locator) {
  const page = figure.page();
  // Held on the document: a page that streams in can replace the figure itself.
  await page.evaluate(() => {
    const held = window as typeof window & { releaseFigures?: () => void };
    const stay = (event: Event) => {
      if ((event.target as Element).closest("a.source-figure")) event.preventDefault();
    };
    document.addEventListener("click", stay, true);
    held.releaseFigures = () => document.removeEventListener("click", stay, true);
  });
  await expect(async () => {
    if ((await figure.getAttribute("aria-expanded")) !== "true") await figure.dispatchEvent("click");
    await expect(figure).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  await page.keyboard.press("Escape");
  await expect(figure).toHaveAttribute("aria-expanded", "false");
  await page.evaluate(() => (window as typeof window & { releaseFigures?: () => void }).releaseFigures?.());
  await figure.blur();
}
