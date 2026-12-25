/**
 * Fails when a page sends more than its payload budget.
 *
 *   npm run validate:payload-budgets
 *     Checks every page `next build` prerendered, in the folders of a plain
 *     build and of one for Vercel. Needs no database, but a
 *     page built without one is smaller, so the check is only strict on a
 *     pull request's Vercel preview. A production build reports without
 *     failing. Pages rendered on demand (country tabs, constitutions) are not
 *     measured here, but the scripts of the country tabs are.
 *
 *   npm run validate:payload-budgets -- --base-url=http://localhost:3000
 *     Requests every budgeted page, including the on-demand ones, from a
 *     running production server (`next start`).
 */
import { globSync } from "node:fs";

import {
  PAYLOAD_BUDGETS,
  PAYLOAD_BUDGET_VERSION,
  payloadBudgetBlocksBuild,
  payloadBudgetErrors,
  SCRIPT_BUDGETS,
  scriptBudgetErrors,
  unmeasuredPayloadsBlockBuild,
  type PayloadMeasurement,
} from "@/lib/platform/payload-budget";
import { measureBuildDirectory, measurePageScripts } from "@/lib/platform/payload-files";

const BUILD_DIRECTORY = ".next";

async function responseBytes(url: URL, headers: HeadersInit = {}): Promise<number> {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return (await response.arrayBuffer()).byteLength;
}

async function measureServer(baseUrl: string): Promise<PayloadMeasurement[]> {
  const measurements: PayloadMeasurement[] = [];
  for (const budget of PAYLOAD_BUDGETS) {
    const sample = budget.sample ?? budget.route;
    if (sample.includes("[")) continue;
    const url = new URL(sample, baseUrl);
    measurements.push({
      path: sample,
      html: await responseBytes(url),
      rsc: await responseBytes(url, { RSC: "1" }),
    });
  }
  return measurements;
}

async function main() {
  const baseUrl = process.argv
    .find((argument) => argument.startsWith("--base-url="))
    ?.slice("--base-url=".length);
  const { measured: measurements, unmeasured } = baseUrl
    ? { measured: await measureServer(baseUrl), unmeasured: [] }
    : measureBuildDirectory(BUILD_DIRECTORY);
  if (measurements.length === 0) {
    if (baseUrl || unmeasuredPayloadsBlockBuild(process.env)) {
      throw new Error("no page payloads were measured");
    }
    // Say where the pages went, so the check can be pointed at them.
    const pages = globSync(["{.next,.vercel}/**/{terms,terms.*}"]).slice(0, 8);
    console.warn(
      `NOT MEASURED: this host's build keeps no page documents in ${BUILD_DIRECTORY}/server/app or ${BUILD_DIRECTORY}/server/route-cache. Page sizes were not checked here. Found instead: ${pages.join(", ") || "nothing"}`,
    );
    return;
  }

  if (unmeasured.length > 0) {
    const message = `NOT MEASURED: ${unmeasured.length} prerendered pages have no files where a build keeps them: ${unmeasured.slice(0, 8).join(", ")}${unmeasured.length > 8 ? ", and more" : ""}`;
    if (unmeasuredPayloadsBlockBuild(process.env)) throw new Error(message);
    console.warn(message);
  }

  if (process.argv.includes("--print")) {
    for (const { path: route, html, rsc } of [...measurements].sort(
      (left, right) => right.html - left.html,
    )) {
      console.log(`${route}\thtml ${html}\trsc ${rsc}`);
    }
  }
  const scripts = baseUrl ? [] : SCRIPT_BUDGETS.map(({ page }) => ({ page, bytes: measurePageScripts(BUILD_DIRECTORY, page) }));
  const unlisted = scripts.filter(({ bytes }) => bytes === null).map(({ page }) => page);
  if (unlisted.length > 0) {
    const message = `NOT MEASURED: the build does not say which scripts these pages load: ${unlisted.join(", ")}`;
    if (unmeasuredPayloadsBlockBuild(process.env)) throw new Error(message);
    console.warn(message);
  }
  const scriptSizes = scripts.flatMap(({ page, bytes }) => (bytes === null ? [] : [{ page, bytes }]));
  if (process.argv.includes("--print")) {
    for (const { page, bytes } of scriptSizes) console.log(`${page}\tscripts ${bytes}`);
  }
  const errors = [...payloadBudgetErrors(measurements), ...scriptBudgetErrors(scriptSizes)];
  if (errors.length > 0) {
    const message = `Payload budget exceeded:\n${errors.map((error) => `- ${error}`).join("\n")}`;
    if (payloadBudgetBlocksBuild(process.env)) throw new Error(message);
    console.warn(`${message}\nReported only: a production deploy is not blocked by page size.`);
    return;
  }
  console.log(
    `${PAYLOAD_BUDGET_VERSION}: ${measurements.length} pages are within their HTML and RSC limits, and ${scriptSizes.length} within their script limits.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
