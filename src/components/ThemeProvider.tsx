"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  readResolvedTheme,
  readStoredTheme,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type Theme,
} from "@/lib/theme";

const ThemeContext = createContext<{
  theme: Theme;
  resolved: ResolvedTheme;
  setTheme: (t: Theme) => void;
}>({
  theme: "system",
  resolved: "light",
  setTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

function getThemeState(): `${Theme}:${ResolvedTheme}` {
  return `${readStoredTheme()}:${readResolvedTheme()}`;
}

function getServerThemeState(): `${Theme}:light` {
  return "system:light";
}

function subscribeTheme(listener: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const notify = () => listener();
  mq.addEventListener("change", notify);
  window.addEventListener("storage", notify);
  window.addEventListener("civica-theme-change", notify);
  return () => {
    mq.removeEventListener("change", notify);
    window.removeEventListener("storage", notify);
    window.removeEventListener("civica-theme-change", notify);
  };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const themeState = useSyncExternalStore(
    subscribeTheme,
    getThemeState,
    getServerThemeState,
  );
  const [theme, resolved] = themeState.split(":") as [Theme, ResolvedTheme];

  // The <head> script has already stamped the right theme. Read the live value
  // here, not `resolved`: the hydration render still carries the server's
  // "light", and writing that would flash a dark reader's page.
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", readResolvedTheme());
  }, [resolved]);

  const setTheme = (t: Theme) => {
    window.localStorage.setItem(THEME_STORAGE_KEY, t);
    window.dispatchEvent(new Event("civica-theme-change"));
  };

  return (
    <ThemeContext.Provider value={{ theme, resolved, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
