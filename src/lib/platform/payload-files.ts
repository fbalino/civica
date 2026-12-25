import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";

import type { PayloadMeasurement } from "./payload-budget";

export interface BuildPayloads {
  measured: PayloadMeasurement[];
  /** Prerendered pages whose files are in neither place this looks. They have no size here, not a size of zero. */
  unmeasured: string[];
}

const ROUTE_CACHE = "server/route-cache/APP_PAGE";

/**
 * The size of every page `next build` prerendered, from the files on disk.
 * `next build` alone keeps a page at `server/app/<route>.html`. With a
 * deployment adapter, as on Vercel, it keeps it under a hash of its source
 * route: `server/route-cache/APP_PAGE/<hash>/$/<route>.html`
 * (`getRouteCacheKey` in next/dist/server/lib/route-cache-key). The home page
 * is `index` in both.
 */
export function measureBuildDirectory(buildDirectory: string): BuildPayloads {
  const manifestPath = path.join(buildDirectory, "prerender-manifest.json");
  if (!existsSync(manifestPath)) throw new Error(`${manifestPath} is missing; run \`next build\` first`);
  const { routes } = JSON.parse(readFileSync(manifestPath, "utf8")) as { routes: Record<string, { dataRoute: string | null }> };

  const documents = new Map<string, string[]>();
  const cache = path.join(buildDirectory, ROUTE_CACHE);
  for (const file of globSync("*/$/**/*.html", { cwd: cache })) {
    const page = file.split(path.sep).slice(2).join("/").replace(/\.html$/, "");
    documents.set(page, [...(documents.get(page) ?? []), path.join(cache, file.replace(/\.html$/, ""))]);
  }

  const payloads: BuildPayloads = { measured: [], unmeasured: [] };
  for (const [route, { dataRoute }] of Object.entries(routes)) {
    // Files such as /sitemap.xml are prerendered without a page document.
    if (!dataRoute?.endsWith(".rsc")) continue;
    const page = route === "/" ? "index" : route.slice(1);
    const stems = [path.join(buildDirectory, "server/app", page), ...(documents.get(page) ?? [])].filter((stem) => existsSync(`${stem}.html`) && existsSync(`${stem}.rsc`));
    if (stems.length === 0) {
      payloads.unmeasured.push(route);
      continue;
    }
    const largest = (extension: string) => Math.max(...stems.map((stem) => statSync(`${stem}${extension}`).size));
    payloads.measured.push({ path: route, html: largest(".html"), rsc: largest(".rsc") });
  }
  return payloads;
}

/**
 * Bytes of script a page adds to what every page loads, whether or not the
 * build rendered it. `next build` writes beside each page which files its
 * browser components need. Null when that list is not there.
 */
export function measurePageScripts(buildDirectory: string, page: string): number | null {
  const list = path.join(buildDirectory, "server/app", page, "page_client-reference-manifest.js");
  if (!existsSync(list)) return null;
  const written: { __RSC_MANIFEST?: Record<string, { entryJSFiles?: Record<string, string[]> }> } = {};
  runInNewContext(readFileSync(list, "utf8"), written);
  const files = written.__RSC_MANIFEST?.[`/${page}/page`]?.entryJSFiles;
  if (!files) return null;
  return [...new Set(Object.values(files).flat())].reduce((sum, file) => sum + statSync(path.join(buildDirectory, file)).size, 0);
}
