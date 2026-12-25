/**
 * Fails when a page sends more than its payload budget.
 *
 *   npm run validate:payload-budgets
 *     Checks every page `next build` prerendered. Needs no database, but a
 *     page built without one is smaller, so the check is only strict on a
 *     pull request's Vercel preview. A production build reports without
 *     failing. Pages rendered on demand (country tabs, constitutions) are not
 *     measured here.
 *
 *   npm run validate:payload-budgets -- --base-url=http://localhost:3000
 *     Requests every budgeted page, including the on-demand ones, from a
 *     running production server (`next start`).
 */
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import {
  PAYLOAD_BUDGETS,
  PAYLOAD_BUDGET_VERSION,
  payloadBudgetBlocksBuild,
  payloadBudgetErrors,
  unmeasuredPayloadsBlockBuild,
  type PayloadMeasurement,
} from "@/lib/platform/payload-budget";

const BUILD_DIRECTORY = ".next";

function measureBuild(): PayloadMeasurement[] {
  const manifestPath = path.join(BUILD_DIRECTORY, "prerender-manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`${manifestPath} is missing; run \`next build\` first`);
  }
  const { routes } = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    routes: Record<string, { dataRoute: string | null }>;
  };
  return Object.keys(routes).flatMap((route) => {
    const file = path.join(
      BUILD_DIRECTORY,
      "server/app",
      route === "/" ? "index" : route,
    );
    // Files such as /sitemap.xml are prerendered without a page document.
    if (!existsSync(`${file}.html`)) return [];
    return [
      {
        path: route,
        html: statSync(`${file}.html`).size,
        rsc: statSync(`${file}.rsc`).size,
      },
    ];
  });
}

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
  const measurements = baseUrl ? await measureServer(baseUrl) : measureBuild();
  if (measurements.length === 0) {
    if (baseUrl || unmeasuredPayloadsBlockBuild(process.env)) {
      throw new Error("no page payloads were measured");
    }
    // Say where the pages went, so the check can be pointed at them.
    const pages = globSync(["{.next,.vercel}/**/{terms,terms.*}"]).slice(0, 8);
    console.warn(
      `NOT MEASURED: this host's build keeps no page documents in ${BUILD_DIRECTORY}/server/app. Page sizes were not checked here. Found instead: ${pages.join(", ") || "nothing"}`,
    );
    return;
  }

  if (process.argv.includes("--print")) {
    for (const { path: route, html, rsc } of [...measurements].sort(
      (left, right) => right.html - left.html,
    )) {
      console.log(`${route}\thtml ${html}\trsc ${rsc}`);
    }
  }
  const errors = payloadBudgetErrors(measurements);
  if (errors.length > 0) {
    const message = `Payload budget exceeded:\n${errors.map((error) => `- ${error}`).join("\n")}`;
    if (payloadBudgetBlocksBuild(process.env)) throw new Error(message);
    console.warn(`${message}\nReported only: a production deploy is not blocked by page size.`);
    return;
  }
  console.log(
    `${PAYLOAD_BUDGET_VERSION}: ${measurements.length} pages are within their HTML and RSC limits.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
