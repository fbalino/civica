"use client";

import { useTheme } from "./ThemeProvider";
import { Tooltip } from "./editorial/Tooltip";

export function ThemeToggle() {
  const { resolved, setTheme } = useTheme();
  const nextTheme = resolved === "dark" ? "light" : "dark";
  const label = `Switch to ${nextTheme} mode`;

  return (
    <Tooltip content={label}>
      <button type="button" className="icon-button" onClick={() => setTheme(nextTheme)} aria-label={label}>
        <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" />
          <path d="M10 3.8a6.2 6.2 0 0 1 0 12.4Z" fill="currentColor" stroke="none" />
        </svg>
      </button>
    </Tooltip>
  );
}
