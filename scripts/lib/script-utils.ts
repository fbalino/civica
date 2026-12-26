/**
 * Shared helpers for scripts under `scripts/`.
 *
 * Kept inside `scripts/lib/` so production modules under `src/` never depend
 * on script tooling.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { config as dotenvConfig } from "dotenv";

/**
 * Load `.env.local` without overriding any variable already present in
 * `target` (including an explicit empty string such as `DATABASE_URL=""`).
 */
export function loadLocalEnv(
  envPath: string = ".env.local",
  target: Record<string, string | undefined> = process.env,
): void {
  dotenvConfig({
    path: envPath,
    override: false,
    quiet: true,
    processEnv: target as Record<string, string>,
  });
}

/** Throw a prefixed error message for validators and CLI scripts. */
export function fail(prefix: string, message: string): never {
  throw new Error(`${prefix}: ${message}`);
}

/** Compute lowercase hexadecimal SHA-256 of UTF-8 text or raw bytes. */
export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** Compute lowercase hexadecimal SHA-256 of a file on disk. */
export function sha256File(filePath: string): string {
  return sha256Hex(readFileSync(filePath));
}

export interface WalkFilesOptions {
  /** Only include files whose name ends with one of these suffixes. */
  extensions?: readonly string[];
  /** Directory basenames to skip completely. */
  skipDirs?: readonly string[];
  /** Optional predicate; return `true` to exclude a file. */
  exclude?: (name: string, fullPath: string) => boolean;
}

/** Recursively list files under `dir`. */
export function walkFiles(
  dir: string,
  options: WalkFilesOptions = {},
): string[] {
  const skip = options.skipDirs ? new Set(options.skipDirs) : null;
  const exts = options.extensions;
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skip?.has(entry.name)) continue;
      out.push(...walkFiles(full, options));
    } else if (
      (!exts || exts.some((ext) => entry.name.endsWith(ext))) &&
      !options.exclude?.(entry.name, full)
    ) {
      out.push(full);
    }
  }
  return out;
}

export interface RequireFragmentsOptions {
  root?: string;
  /** Called for each missing fragment; defaults to throwing an Error. */
  onMissing?: (message: string) => void;
}

/**
 * Verify every literal fragment appears in a file and return the file text.
 * By default throws on the first missing fragment; pass `onMissing` to collect
 * multiple errors or throw a custom formatted message.
 */
export function requireFragments(
  relativePath: string,
  fragments: readonly string[],
  options: RequireFragmentsOptions = {},
): string {
  const fullPath = options.root
    ? path.join(options.root, relativePath)
    : relativePath;
  const source = readFileSync(fullPath, "utf8");
  for (const fragment of fragments) {
    if (!source.includes(fragment)) {
      const message = `${relativePath} is missing ${fragment}`;
      if (options.onMissing) options.onMissing(message);
      else throw new Error(message);
    }
  }
  return source;
}

/**
 * Replace line and block comments with spaces while preserving string and
 * template literals, newlines, and tabs so line numbers and SQL strings stay
 * intact. Pass `{ maskStrings: true }` to also blank the interiors of quoted
 * and template literals.
 */
export function maskComments(
  source: string,
  options: { maskStrings?: boolean } = {},
): string {
  const maskStrings = options.maskStrings === true;
  let output = "";
  let index = 0;
  let mode: "code" | "line" | "block" | "single" | "double" | "template" =
    "code";

  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];

    if (mode === "code") {
      if (char === "/" && next === "/") {
        mode = "line";
        output += "  ";
        index += 2;
        continue;
      }
      if (char === "/" && next === "*") {
        mode = "block";
        output += "  ";
        index += 2;
        continue;
      }
      if (char === "'") mode = "single";
      else if (char === '"') mode = "double";
      else if (char === "`") mode = "template";
      output += char;
      index++;
      continue;
    }

    if (mode === "line") {
      if (char === "\n") {
        mode = "code";
        output += char;
      } else {
        output += char === "\t" ? "\t" : " ";
      }
      index++;
      continue;
    }

    if (mode === "block") {
      if (char === "*" && next === "/") {
        mode = "code";
        output += "  ";
        index += 2;
        continue;
      }
      output += char === "\n" ? "\n" : char === "\t" ? "\t" : " ";
      index++;
      continue;
    }

    if (char === "\\") {
      if (maskStrings) {
        output += "  ";
      } else {
        output += char + (source[index + 1] ?? "");
      }
      index += 2;
      continue;
    }
    const closing =
      (mode === "single" && char === "'") ||
      (mode === "double" && char === '"') ||
      (mode === "template" && char === "`");
    if (closing) {
      output += char;
      mode = "code";
    } else if (maskStrings) {
      output += char === "\n" ? "\n" : char === "\t" ? "\t" : " ";
    } else {
      output += char;
    }
    index++;
  }

  return output;
}
