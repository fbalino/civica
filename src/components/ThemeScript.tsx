import { THEME_SCRIPT } from "@/lib/theme";

/**
 * Stamps the reader's theme on <html> before first paint, so a dark-mode
 * reader never sees the light page. Render it first in <head>. The script is a
 * constant: it reads the reader's own saved choice, stores nothing, and needs
 * no analytics consent.
 */
export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />;
}
