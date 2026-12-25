/**
 * Reads `src/app/styles/tokens.css` into a queryable model: which tokens
 * exist, and what each resolves to in each theme.
 */
import postcss, { type Declaration, type Root, type Rule } from "postcss";

export const TOKEN_STYLESHEET = "src/app/styles/tokens.css";
export type Theme = "light" | "dark";

export interface TokenModel {
  light: ReadonlyMap<string, string>;
  /** Dark overrides only; `resolve` falls back to the light definition. */
  dark: ReadonlyMap<string, string>;
  /** Roles in a block whose comment starts with `@theme-independent`. */
  themeIndependent: ReadonlySet<string>;
  lines: ReadonlyMap<string, number>;
  /** The comment at the end of a token's own line: what it is for. */
  notes: ReadonlyMap<string, string>;
  /** The value with every `var()` replaced by what it points at. */
  resolve: (name: string, theme: Theme) => string;
}

const ROOT_SELECTOR = /^(?::root|html:root)$/;
const DARK_SELECTOR = /^\[data-theme="?dark"?\]$/;

/** `:root` or the dark theme, at the top level: the only places a token is defined. */
export function isTokenBlock(node: { type: string } | undefined): boolean {
  if (node?.type !== "rule") return false;
  const { selector, parent } = node as Rule;
  return parent?.type === "root" && (ROOT_SELECTOR.test(selector) || DARK_SELECTOR.test(selector));
}

export function readTokenModel(css: string | Root): TokenModel {
  const root = typeof css === "string" ? postcss.parse(css) : css;
  const light = new Map<string, string>();
  const dark = new Map<string, string>();
  const themeIndependent = new Set<string>();
  const lines = new Map<string, number>();
  const notes = new Map<string, string>();

  for (const node of root.nodes) {
    // Media-scoped overrides adjust a scale; they never define a token.
    if (node.type !== "rule") continue;
    const target = ROOT_SELECTOR.test(node.selector) ? light : DARK_SELECTOR.test(node.selector) ? dark : null;
    if (!target) continue;
    const note = node.prev();
    const independent = note?.type === "comment" && note.text.startsWith("@theme-independent");
    node.each((child) => {
      const before = child.prev();
      if (child.type === "comment" && before?.type === "decl" && !(child.raws.before ?? "").includes("\n")) notes.set(before.prop, child.text);
      if (child.type !== "decl" || !child.prop.startsWith("--")) return;
      const { prop, value } = child as Declaration;
      target.set(prop, value.replace(/\s+/g, " ").trim());
      if (target === light) lines.set(prop, child.source?.start?.line ?? 0);
      if (independent) themeIndependent.add(prop);
    });
  }

  const resolve = (name: string, theme: Theme, seen: readonly string[] = []): string => {
    if (seen.includes(name)) throw new Error(`token cycle: ${[...seen, name].join(" -> ")}`);
    const value = (theme === "dark" ? dark.get(name) : undefined) ?? light.get(name);
    if (value === undefined) throw new Error(`unknown token ${name}`);
    return value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, inner: string) => resolve(inner, theme, [...seen, name]));
  };
  return { light, dark, themeIndependent, lines, notes, resolve: (name, theme) => resolve(name, theme) };
}
