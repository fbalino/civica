/**
 * validate-doc-references — CLM-011 documentation-drift guard.
 * Deterministic, DB-free, network-free.
 *
 *   Run with:  npm run validate:doc-references
 *
 * Checks, in order (any failure sets a non-zero exit code; all checks
 * still run and report so a single pass shows every problem):
 *
 *   1. npm script existence — every `npm run <token>` mention in
 *      README.md, README.template.md, and AGENTS.md resolves to a real
 *      `package.json` script (brace-expansions and trailing `:*`
 *      families are expanded/prefix-checked first). Every repo file and
 *      chained script named inside `package.json` itself must exist too.
 *   2. Route link existence — every internal route mention (backtick
 *      spans, markdown links, civicaatlas.org absolute links, ASCII
 *      diagram citations, bracket-dynamic segments, trailing `/*` and
 *      `/...` families) across README.md, README.template.md,
 *      AGENTS.md, DESIGN.md, and .env.example resolves against a
 *      DIRECT `src/app` route. Unlike `validate-doc-sources.ts`'s
 *      redirect-destination checker, this NEVER consults
 *      `next.config.ts` redirects — a route that only resolves through
 *      a redirect is reported as broken, because prose citing it reads
 *      as if it were a live page.
 *   3. Schema table count — AGENTS.md's "**N tables**" literal in
 *      `## Database` must equal the live `pgTable(...)` declaration
 *      count in `src/lib/db/schema.ts`.
 *   4. CRON_SECRET scope wording — no operational doc (AGENTS.md,
 *      README.md, README.template.md, .env.example) may still claim
 *      CRON_SECRET's scope is narrowly `/api/cron/pulse/*`; each must
 *      name the broad `/api/cron/*` scope somewhere near its
 *      CRON_SECRET description.
 *   5. Repo-relative file pointers — every backtick-wrapped
 *      repo-relative path named in README.md, README.template.md,
 *      AGENTS.md, DESIGN.md, docs/commands.md, the handoff and every
 *      docs/agent-context page exists on disk. `~/civica/plan/...`
 *      references are out of scope by design (owner-global planning
 *      convention, not a repo link).
 *   6. README freshness — README.md's embedded template hash equals a
 *      fresh SHA-256 of README.template.md, and its generated-body hash
 *      equals the actual body bytes. This catches both an unregenerated
 *      template edit and a direct README.md edit.
 *   7. Project memory — the required project-memory files exist,
 *      their command/file pointers participate in checks 1/5, and the
 *      current architecture summary names `/country/:slug` (not the
 *      retired `/factbook/:slug`) as the Atlas redirect target.
 *   8. Design names — every token, class, and component DESIGN.md,
 *      AGENTS.md and docs/agent-context/pages.md name exists in
 *      tokens.css, a stylesheet, or a component export.
 *   9. Size and freshness — AGENTS.md and the handoff stay under their
 *      limits, and the handoff is at most a week older than the newest
 *      dated plan or decision.
 */

import { existsSync, promises as fs, readdirSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

import {
  extractNpmScriptMentions,
  findMissingScriptFiles,
  findUnknownChainedScripts,
  findUnknownNpmScripts,
  extractRouteMentions,
  routeMentionResolves,
  extractDesignNames,
  extractRepoFilePointers,
  findUnknownDesignNames,
  countPgTableDeclarations,
  extractDocumentedTableCount,
  hasStaleCronSecretScopeClaim,
  mentionsCronSecret,
  mentionsBroadCronScope,
  extractEmbeddedTemplateHash,
  extractEmbeddedGeneratedBodyHash,
  computeGeneratedReadmeBodyHash,
  hasStaleAtlasRedirectMemoryClaim,
  mentionsCurrentAtlasRedirectTarget,
  SIZE_LIMITS,
  findSizeProblems,
  HANDOFF_MAX_LAG_DAYS,
  extractHandoffDate,
  newestRecordedDate,
  daysBetween,
  type DesignNames,
} from "../src/lib/docs/doc-references";
import { scanAppRoutes } from "../src/lib/docs/routes";

const ROOT = process.cwd();

interface Report {
  errors: string[];
  info: string[];
}

function parseArgs(argv: string[]): { help: boolean } {
  return { help: argv.includes("--help") || argv.includes("-h") };
}

async function readFile(relPath: string): Promise<string> {
  return fs.readFile(path.join(ROOT, relPath), "utf8");
}

async function fileExists(relPath: string): Promise<boolean> {
  try {
    await fs.access(path.join(ROOT, relPath));
    return true;
  } catch {
    return false;
  }
}

// Surfaces scanned for npm-script and route mentions.
const CORE_DOC_SURFACES = ["README.md", "README.template.md", "AGENTS.md", "DESIGN.md"];
// Every page AGENTS.md sends an agent to, including ones added later.
const AGENT_CONTEXT_PAGES = readdirSync(path.join(ROOT, "docs/agent-context"))
  .filter((file) => file.endsWith(".md"))
  .sort()
  .map((file) => `docs/agent-context/${file}`);
const PROJECT_MEMORY_SURFACES = [
  ...AGENT_CONTEXT_PAGES,
  "docs/commands.md",
  "plan/current-handoff.md",
];
const OPERATIONAL_REFERENCE_SURFACES = [...CORE_DOC_SURFACES, ...PROJECT_MEMORY_SURFACES];
const ROUTE_SURFACES = [...CORE_DOC_SURFACES, ...AGENT_CONTEXT_PAGES, ".env.example"];
const CRON_SCOPE_SURFACES = [
  "AGENTS.md",
  ...AGENT_CONTEXT_PAGES,
  "README.md",
  "README.template.md",
  ".env.example",
];

// ─────────────────────────────────────────────────────────────────────
// 1. npm script existence
// ─────────────────────────────────────────────────────────────────────

async function runNpmScriptCheck(report: Report): Promise<void> {
  const pkgRaw = await readFile("package.json");
  const pkg = JSON.parse(pkgRaw) as { scripts?: Record<string, string> };
  const scripts = pkg.scripts ?? {};
  const knownScripts = new Set(Object.keys(scripts));

  const missingFiles = findMissingScriptFiles(scripts, (file) =>
    existsSync(path.join(ROOT, file)),
  );
  for (const { script, path: file } of missingFiles) {
    report.errors.push(`[npm-scripts] package.json: "${script}" names a missing file: ${file}`);
  }
  const unknownTargets = findUnknownChainedScripts(scripts);
  for (const { script, target } of unknownTargets) {
    report.errors.push(`[npm-scripts] package.json: "${script}" runs unknown script "${target}"`);
  }
  if (missingFiles.length === 0 && unknownTargets.length === 0) {
    report.info.push(
      `[npm-scripts] all ${knownScripts.size} package.json scripts name existing files and scripts`,
    );
  }

  let totalMentions = 0;
  let totalUnknown = 0;
  for (const surface of OPERATIONAL_REFERENCE_SURFACES) {
    const text = await readFile(surface);
    const mentions = extractNpmScriptMentions(text);
    totalMentions += mentions.length;
    const unknown = findUnknownNpmScripts(mentions, knownScripts);
    totalUnknown += unknown.length;
    for (const u of unknown) {
      report.errors.push(
        `[npm-scripts] ${surface}: "npm run ${u.raw}" — no matching script(s) in package.json (${u.scripts.join(", ")})`,
      );
    }
  }
  report.info.push(
    `[npm-scripts] ${totalMentions} "npm run" mention(s) checked across ${OPERATIONAL_REFERENCE_SURFACES.length} surface(s), ${totalUnknown} unknown`,
  );
}

// ─────────────────────────────────────────────────────────────────────
// 2. Route link existence (direct app routes only — never redirects)
// ─────────────────────────────────────────────────────────────────────

async function runRouteCheck(report: Report): Promise<void> {
  const routes = await scanAppRoutes();

  let totalMentions = 0;
  let totalBroken = 0;
  for (const surface of ROUTE_SURFACES) {
    const text = await readFile(surface);
    const mentions = extractRouteMentions(text);
    totalMentions += mentions.length;
    for (const mention of mentions) {
      if (!routeMentionResolves(mention, routes)) {
        totalBroken++;
        report.errors.push(
          `[routes] ${surface}: "${mention.raw}" does not resolve to a direct app route (redirect-only or dead)`,
        );
      }
    }
  }
  report.info.push(
    `[routes] ${totalMentions} route mention(s) checked across ${ROUTE_SURFACES.length} surface(s) against ${routes.length} app route(s), ${totalBroken} broken`,
  );
}

// ─────────────────────────────────────────────────────────────────────
// 3. Schema table count
// ─────────────────────────────────────────────────────────────────────

async function runSchemaTableCountCheck(report: Report): Promise<void> {
  const [agentsText, schemaText] = await Promise.all([
    readFile("AGENTS.md"),
    readFile("src/lib/db/schema.ts"),
  ]);
  const documented = extractDocumentedTableCount(agentsText);
  const actual = countPgTableDeclarations(schemaText);

  if (documented === null) {
    report.errors.push(
      `[schema-count] AGENTS.md "## Database" section does not state a "**N tables**" literal`,
    );
    return;
  }
  if (documented !== actual) {
    report.errors.push(
      `[schema-count] AGENTS.md claims ${documented} tables; src/lib/db/schema.ts has ${actual} pgTable(...) declarations`,
    );
    return;
  }
  report.info.push(`[schema-count] AGENTS.md's ${documented} tables matches schema.ts's live pgTable(...) count`);
}

// ─────────────────────────────────────────────────────────────────────
// 4. CRON_SECRET scope wording
// ─────────────────────────────────────────────────────────────────────

async function runCronScopeCheck(report: Report): Promise<void> {
  let staleFound = 0;
  let checked = 0;
  for (const surface of CRON_SCOPE_SURFACES) {
    const text = await readFile(surface);
    if (hasStaleCronSecretScopeClaim(text)) {
      staleFound++;
      report.errors.push(
        `[cron-scope] ${surface}: still claims the stale narrow "/api/cron/pulse/*" CRON_SECRET scope`,
      );
    }
    if (mentionsCronSecret(text)) {
      checked++;
      if (!mentionsBroadCronScope(text)) {
        report.errors.push(
          `[cron-scope] ${surface}: documents CRON_SECRET but never names the broad "/api/cron/*" scope`,
        );
      }
    }
  }
  if (staleFound === 0) {
    report.info.push(
      `[cron-scope] no stale "/api/cron/pulse/*"-only CRON_SECRET scope claims; ${checked} surface(s) documenting CRON_SECRET all name "/api/cron/*"`,
    );
  }
}

// ─────────────────────────────────────────────────────────────────────
// 5. Repo-relative file pointers
// ─────────────────────────────────────────────────────────────────────

async function runFilePointerCheck(report: Report): Promise<void> {
  let totalPointers = 0;
  let totalMissing = 0;
  for (const surface of OPERATIONAL_REFERENCE_SURFACES) {
    const text = await readFile(surface);
    const pointers = extractRepoFilePointers(text);
    totalPointers += pointers.length;
    for (const pointer of pointers) {
      if (!(await fileExists(pointer))) {
        totalMissing++;
        report.errors.push(`[file-pointers] ${surface}: "${pointer}" does not exist on disk`);
      }
    }
  }
  report.info.push(
    `[file-pointers] ${totalPointers} repo-relative file pointer(s) checked across ${OPERATIONAL_REFERENCE_SURFACES.length} surface(s), ${totalMissing} missing`,
  );
}

// ─────────────────────────────────────────────────────────────────────
// 6. README freshness (embedded template hash)
// ─────────────────────────────────────────────────────────────────────

async function runReadmeFreshnessCheck(report: Report): Promise<void> {
  const [readmeText, templateText] = await Promise.all([
    readFile("README.md"),
    readFile("README.template.md"),
  ]);
  const embedded = extractEmbeddedTemplateHash(readmeText);
  if (!embedded) {
    report.errors.push(
      `[readme-freshness] README.md has no embedded "Template SHA-256:" banner line — run npm run regenerate:readme`,
    );
    return;
  }
  const fresh = createHash("sha256").update(templateText, "utf8").digest("hex");
  if (embedded !== fresh) {
    report.errors.push(
      `[readme-freshness] README.md's embedded template hash is stale (README.template.md changed without regenerating). Run: npm run regenerate:readme`,
    );
    return;
  }
  const embeddedBody = extractEmbeddedGeneratedBodyHash(readmeText);
  if (!embeddedBody) {
    report.errors.push(
      `[readme-freshness] README.md has no embedded "Generated body SHA-256:" banner line — run npm run regenerate:readme`,
    );
    return;
  }
  const freshBody = computeGeneratedReadmeBodyHash(readmeText);
  if (embeddedBody !== freshBody) {
    report.errors.push(
      `[readme-freshness] README.md's generated body was edited directly. Edit README.template.md, then run: npm run regenerate:readme`,
    );
    return;
  }
  report.info.push(
    `[readme-freshness] README.md's template and generated-body hashes both match`,
  );
}

// ─────────────────────────────────────────────────────────────────────
// 7. Project-memory runtime claims
// ─────────────────────────────────────────────────────────────────────

async function runProjectMemoryCheck(report: Report): Promise<void> {
  const missing: string[] = [];
  for (const surface of PROJECT_MEMORY_SURFACES) {
    if (!(await fileExists(surface))) missing.push(surface);
  }
  if (missing.length > 0) {
    report.errors.push(`[project-memory] missing required file(s): ${missing.join(", ")}`);
    return;
  }

  for (const surface of PROJECT_MEMORY_SURFACES) {
    const content = await readFile(surface);
    if (hasStaleAtlasRedirectMemoryClaim(content)) {
      report.errors.push(
        `[project-memory] ${surface} still says Atlas country redirects target retired /factbook/:slug`,
      );
    }
  }
  report.info.push(
    `[project-memory] all ${PROJECT_MEMORY_SURFACES.length} shared context surfaces exist with no stale redirect claims`,
  );
}

// ─────────────────────────────────────────────────────────────────────
// 8. Design-system names
// ─────────────────────────────────────────────────────────────────────

// Not every context page: elsewhere "--x" is a command flag, not a token.
const DESIGN_NAME_SURFACES = ["DESIGN.md", "AGENTS.md", "docs/agent-context/pages.md"];

async function readDefinedDesignNames(): Promise<DesignNames> {
  const defined: DesignNames = { tokens: new Set(), classes: new Set(), components: new Set() };
  const collect = (into: Set<string>, text: string, pattern: RegExp) => {
    for (const match of text.matchAll(pattern)) into.add(match[1]);
  };
  // base.css sets the few properties that depend on the page, such as --docked-bar-height.
  for (const sheet of ["tokens", "base"]) {
    collect(defined.tokens, await readFile(`src/app/styles/${sheet}.css`), /^\s*(--[\w-]+):/gm);
  }
  for (const file of await fs.readdir(path.join(ROOT, "src"), { recursive: true })) {
    if (file.endsWith(".css")) collect(defined.classes, await readFile(`src/${file}`), /\.([a-z][\w-]*)/g);
    if (file.startsWith("components/") && file.endsWith(".tsx")) {
      collect(defined.components, await readFile(`src/${file}`), /export (?:default )?(?:async )?(?:function|const|class) ([A-Z]\w*)/g);
    }
  }
  return defined;
}

async function runDesignNameCheck(report: Report): Promise<void> {
  const defined = await readDefinedDesignNames();
  for (const surface of DESIGN_NAME_SURFACES) {
    const unknown = findUnknownDesignNames(extractDesignNames(await readFile(surface)), defined);
    for (const name of unknown) report.errors.push(`[design-names] ${surface}: ${name} does not exist`);
    report.info.push(`[design-names] ${surface}: ${unknown.length} unknown token, class, or component name(s)`);
  }
}

// ─────────────────────────────────────────────────────────────────────
// 9. Size and freshness of the always-read files
// ─────────────────────────────────────────────────────────────────────

async function runSizeAndFreshnessCheck(report: Report): Promise<void> {
  const errorsBefore = report.errors.length;
  for (const limit of SIZE_LIMITS) {
    for (const problem of findSizeProblems(await readFile(limit.path), limit)) {
      report.errors.push(`[size] ${limit.path}: ${problem}. Move detail to docs/agent-context/.`);
    }
  }

  const planFiles = await fs.readdir(path.join(ROOT, "plan"));
  const adrs = (await fs.readdir(path.join(ROOT, "docs/decisions"))).map((file) => `docs/decisions/${file}`);
  const records = await Promise.all(["plan/DECISIONS.md", ...adrs].map(readFile));
  const updated = extractHandoffDate(await readFile("plan/current-handoff.md"));
  const newest = newestRecordedDate(planFiles, records);
  if (updated === null) {
    report.errors.push('[freshness] plan/current-handoff.md has no "**Updated:** YYYY-MM-DD" line');
  } else if (newest !== null && daysBetween(updated, newest) > HANDOFF_MAX_LAG_DAYS) {
    report.errors.push(
      `[freshness] plan/current-handoff.md says ${updated}, but a plan or decision is dated ${newest}. Rewrite the handoff.`,
    );
  }

  if (report.errors.length === errorsBefore) {
    report.info.push(`[size-and-freshness] instruction files are within limits; handoff dated ${updated}`);
  }
}

// ─────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(
      [
        "validate-doc-references — CLM-011 documentation-drift guard",
        "",
        "Usage:",
        "  npm run validate:doc-references",
      ].join("\n"),
    );
    process.exit(0);
  }

  const report: Report = { errors: [], info: [] };

  console.log("=== Civica doc-references validation (CLM-011) ===\n");

  await runNpmScriptCheck(report);
  await runRouteCheck(report);
  await runSchemaTableCountCheck(report);
  await runCronScopeCheck(report);
  await runFilePointerCheck(report);
  await runReadmeFreshnessCheck(report);
  await runProjectMemoryCheck(report);
  await runDesignNameCheck(report);
  await runSizeAndFreshnessCheck(report);

  for (const line of report.info) console.log(`✓ ${line}`);
  if (report.errors.length > 0) {
    console.log("");
    for (const line of report.errors) console.error(`✗ ${line}`);
    console.error(`\n${report.errors.length} doc-reference issue(s) found.`);
    process.exit(1);
  }

  console.log("\nAll doc-references checks passed.");
  process.exit(0);
}

main().catch((err) => {
  console.error("validate-doc-references threw:", err);
  process.exit(1);
});
