/**
 * Theme resolution shared by the pre-paint script and `ThemeProvider`.
 *
 * The reader's choice lives in local storage under `theme` (disclosed at
 * /privacy#storage); without one the operating system decides. The page HTML
 * is cached and theme-neutral, so `THEME_SCRIPT` runs in <head> and stamps
 * `data-theme` before anything is painted. `ThemeProvider` takes over from
 * there.
 */

export const THEME_STORAGE_KEY = "theme";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export function normalizeTheme(value: string | null): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveTheme(theme: Theme, systemDark: boolean): ResolvedTheme {
  return theme === "system" ? (systemDark ? "dark" : "light") : theme;
}

let sessionTheme: Theme | null = null;

/** Storage can be blocked by browser settings; treat that as "no choice". */
export function readStoredTheme(): Theme {
  if (sessionTheme !== null) return sessionTheme;
  try {
    return normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

/** Saves the reader's choice; when storage is blocked, keeps it for this visit. */
export function writeStoredTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    sessionTheme = null;
  } catch {
    sessionTheme = theme;
  }
}

export function readResolvedTheme(): ResolvedTheme {
  return resolveTheme(
    readStoredTheme(),
    window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
}

/**
 * Same rules as `readResolvedTheme`, written out because it must run without
 * the bundle. `src/lib/theme.test.ts` runs both over every combination.
 */
export const THEME_SCRIPT = `(function(){var t=null;try{t=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light")})()`;
