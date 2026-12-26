/**
 * Hero & country illustration asset hygiene validator.
 *
 * Verifies real technical and pairing integrity across country, territory,
 * page, and pilot hero imagery (valid WebP, readable dimensions, bounded
 * byte size <= 1 MiB, exact light/dark pairs, and no raw PNG fallback)
 * without imposing a monochrome/sepia color lock or SHA-256 byte freeze.
 */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { countryHeroPhoto, territoryHeroPhoto } from "../src/lib/data/country-hero-photos";
import { ENGRAVING_CAPTIONS } from "../src/lib/data/engraving-captions";

const ROOT = process.cwd();
const MAX_HERO_BYTES = 1_048_576; // 1 MiB

interface AssetDirSpec {
  relDir: string;
  namePattern: RegExp;
  /** The words every pair must have beside it. */
  captionOf?: (key: string) => string | undefined;
}

const ASSET_DIRS: readonly AssetDirSpec[] = [
  {
    relDir: "public/engravings/countries",
    namePattern: /^([a-z]{3})(-dark)?\.webp$/,
    captionOf: (code) => ENGRAVING_CAPTIONS[code],
  },
  {
    relDir: "public/engravings/territories",
    namePattern: /^([a-z0-9-]+?)(-dark)?\.webp$/,
  },
  {
    relDir: "public/engravings/pages",
    namePattern: /^([a-z0-9-]+?)(-dark)?\.webp$/,
  },
  {
    relDir: "public/image-trials/country-heroes",
    namePattern: /^([a-z0-9-]+?)(-dark)?\.webp$/,
  },
  {
    relDir: "public/hero-art/pages",
    namePattern: /^([a-z0-9-]+?)(-dark)?\.webp$/,
  },
  {
    relDir: "public/hero-art/countries",
    namePattern: /^([a-z]{3})(-dark)?\.webp$/,
    captionOf: (code) => countryHeroPhoto(code)?.lightCaption,
  },
  {
    relDir: "public/hero-art/territories",
    namePattern: /^([a-z0-9-]+?)(-dark)?\.webp$/,
    captionOf: (slug) => territoryHeroPhoto(slug)?.lightCaption,
  },
];

async function checkDirectory(spec: AssetDirSpec): Promise<{ errors: string[]; count: number }> {
  const dirPath = path.join(ROOT, spec.relDir);
  const errors: string[] = [];
  if (!existsSync(dirPath)) {
    return { errors: [`missing asset directory: ${spec.relDir}`], count: 0 };
  }

  const files = (await readdir(dirPath)).sort();
  const variants = new Map<string, Set<"light" | "dark">>();
  let checked = 0;

  for (const file of files) {
    if (file.startsWith(".")) continue;
    const relPath = `${spec.relDir}/${file}`;
    const match = file.match(spec.namePattern);
    if (!match) {
      errors.push(`${relPath}: unexpected filename or non-WebP extension`);
      continue;
    }

    const key = match[1];
    const theme: "light" | "dark" = match[2] ? "dark" : "light";
    const set = variants.get(key) ?? new Set<"light" | "dark">();
    set.add(theme);
    variants.set(key, set);

    const absPath = path.join(dirPath, file);
    const buf = await readFile(absPath);
    if (buf.length === 0 || buf.length > MAX_HERO_BYTES) {
      errors.push(`${relPath}: ${buf.length} bytes outside 1–${MAX_HERO_BYTES}`);
    }

    try {
      const meta = await sharp(buf).metadata();
      if (meta.format !== "webp") {
        errors.push(`${relPath}: expected webp format, got ${meta.format ?? "unknown"}`);
      }
      if (!meta.width || !meta.height) {
        errors.push(`${relPath}: unreadable image dimensions`);
      }
    } catch (err) {
      errors.push(`${relPath}: unreadable image (${err instanceof Error ? err.message : String(err)})`);
    }

    checked += 1;
  }

  for (const [key, themes] of variants) {
    if (!themes.has("light") || !themes.has("dark")) {
      errors.push(`${spec.relDir}/${key}: incomplete light/dark pair`);
    }
    if (spec.captionOf && !spec.captionOf(key)) {
      errors.push(`${spec.relDir}/${key}: missing caption`);
    }
  }

  return { errors, count: checked };
}

async function main(): Promise<void> {
  const errors: string[] = [];
  let totalChecked = 0;

  for (const spec of ASSET_DIRS) {
    const res = await checkDirectory(spec);
    errors.push(...res.errors);
    totalChecked += res.count;
  }

  const layoutPath = path.join(ROOT, "src/app/(reader)/country/[slug]/layout.tsx");
  const layoutSource = await readFile(layoutPath, "utf8");
  if (/engravings[\s\S]{0,500}\.png|\.png[\s\S]{0,500}engravings/.test(layoutSource)) {
    errors.push("src/app/(reader)/country/[slug]/layout.tsx retains a raw PNG engraving fallback");
  }

  if (errors.length > 0) {
    console.error(`FAIL — ${errors.length} hero asset issue(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(`PASS — ${totalChecked} hero assets valid WebP, <= 1 MiB, paired light/dark.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
