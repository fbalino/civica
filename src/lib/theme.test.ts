import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readResolvedTheme, THEME_SCRIPT, writeStoredTheme } from "@/lib/theme";

function browser(stored: string | null | "blocked", systemDark: boolean) {
  const attributes = new Map<string, string>();
  const localStorage = {
    getItem() {
      if (stored === "blocked") throw new Error("storage is disabled");
      return stored;
    },
  };
  const matchMedia = () => ({ matches: systemDark });
  return {
    attributes,
    localStorage,
    matchMedia,
    document: {
      documentElement: {
        setAttribute: (name: string, value: string) => attributes.set(name, value),
      },
    },
  };
}

const CASES: Array<[string | null, boolean, "light" | "dark"]> = [
  ["dark", false, "dark"],
  ["dark", true, "dark"],
  ["light", false, "light"],
  ["light", true, "light"],
  ["system", true, "dark"],
  ["system", false, "light"],
  [null, true, "dark"],
  [null, false, "light"],
  ["nonsense", true, "dark"],
  ["blocked", true, "dark"],
  ["blocked", false, "light"],
];

for (const [stored, systemDark, expected] of CASES) {
  test(`stored ${stored}, system ${systemDark ? "dark" : "light"} → ${expected}, before paint and after`, () => {
    const env = browser(stored, systemDark);
    vm.runInNewContext(THEME_SCRIPT, env);
    assert.equal(env.attributes.get("data-theme"), expected);

    Object.assign(globalThis, { window: env });
    try {
      assert.equal(readResolvedTheme(), expected);
    } finally {
      Reflect.deleteProperty(globalThis, "window");
    }
  });
}

test("saving a theme when localStorage rejects writes keeps the choice for this visit", () => {
  const env = {
    localStorage: {
      getItem() {
        throw new Error("storage is disabled");
      },
      setItem() {
        throw new Error("storage is disabled");
      },
    },
    matchMedia: () => ({ matches: false }),
  };
  Object.assign(globalThis, { window: env });
  try {
    assert.equal(readResolvedTheme(), "light");
    assert.doesNotThrow(() => writeStoredTheme("dark"));
    assert.equal(readResolvedTheme(), "dark");
    assert.doesNotThrow(() => writeStoredTheme("system"));
    assert.equal(readResolvedTheme(), "light");
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
});
