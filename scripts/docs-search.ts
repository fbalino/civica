/**
 * Project-local documentation search for Civica Atlas.
 *
 * Always uses this checkout's `.qmd/index.yml` and `.qmd/index.sqlite`.
 * Refuses to run without `.qmd/index.yml` so searches can never fall back to
 * a personal or global QMD index.
 *
 * Usage:
 *   npm run docs:search -- "how are pages cached"
 *   npm run docs:search -- --history "revalidate = 0"
 *   npm run docs:search -- --lex "CRON_SECRET"
 *   npm run docs:search -- --vec "practice restoring database"
 *   npm run docs:embed [-- --current-only]
 */

import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, existsSync } from "node:fs";
import path from "node:path";

import {
  buildKeywordFallbackQuery,
  buildMissingQmdNotice,
  buildQmdArgs,
  extractKeywordTerms,
  formatQmdHit,
  hasEmbeddedVectors,
  isCurrentDocPath,
  isHistoryDocPath,
  orderQmdCandidates,
  parseDocsSearchArgs,
  resolveQmdCommand,
  type QmdSearchHit,
} from "./docs-search-lib";

function findRepoRoot(startDir: string): string {
  let dir = path.resolve(startDir);
  while (true) {
    if (existsSync(path.join(dir, ".qmd", "index.yml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(
        "Missing .qmd/index.yml in this checkout. Refusing to fall back to any global QMD index.",
      );
    }
    dir = parent;
  }
}

function resolveQmdBinary(): string | null {
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const executables: string[] = [];
  for (const dir of dirs) {
    const candidate = path.join(dir, "qmd");
    try {
      accessSync(candidate, constants.X_OK);
      executables.push(candidate);
    } catch {
      // Not present or not executable here.
    }
  }
  for (const candidate of orderQmdCandidates(executables, path.sep)) {
    const probe = spawnSync(candidate, ["--version"], { stdio: "ignore", timeout: 5000 });
    if (probe.status === 0) return candidate;
  }
  return null;
}

function runRgFallback(root: string, query: string, history: boolean, limit: number): void {
  const tracked = execFileSync("git", ["ls-files", "*.md"], {
    cwd: root,
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter((file) => isCurrentDocPath(file) || (history && isHistoryDocPath(file)));

  const terms = extractKeywordTerms(query);
  const pattern = (terms.length > 0 ? terms : [query])
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");

  const counts = new Map<string, { terms: Set<string>; line: number; text: string; total: number }>();
  try {
    const out = execFileSync(
      "rg",
      ["--no-heading", "--color=never", "-n", "-i", pattern, ...tracked],
      { cwd: root, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
    );
    const termRegex = new RegExp(pattern, "gi");
    for (const row of out.split(/\r?\n/)) {
      const match = row.match(/^([^:]+):(\d+):(.*)$/);
      if (!match) continue;
      const [, file, lineStr, text] = match;
      const hits = text!.match(termRegex) ?? [];
      let entry = counts.get(file!);
      if (!entry) {
        entry = { terms: new Set(), line: Number(lineStr), text: text!.trim(), total: 0 };
        counts.set(file!, entry);
      }
      for (const hit of hits) entry.terms.add(hit.toLowerCase());
      entry.total += hits.length;
    }
  } catch (err: unknown) {
    if ((err as { status?: number })?.status !== 1) throw err;
  }

  const ranked = [...counts.entries()]
    .sort((a, b) => b[1].terms.size - a[1].terms.size || b[1].total - a[1].total || a[0].localeCompare(b[0]))
    .slice(0, limit);

  if (ranked.length === 0) {
    console.log("No matches found.");
    return;
  }
  for (const [file, info] of ranked) {
    const tag = isHistoryDocPath(file) ? " [history]" : "";
    console.log(`${file}:${info.line}${tag}\n  > ${info.text}`);
  }
}

function runQmdJson(qmdBin: string, root: string, args: string[]): QmdSearchHit[] {
  const raw = execFileSync(qmdBin, args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 10 * 1024 * 1024,
  }).trim();
  if (!raw || raw === "[]") return [];
  return JSON.parse(raw) as QmdSearchHit[];
}

function printHelp(): void {
  console.log(
    [
      "Usage: npm run docs:search -- [options] \"<question or keywords>\"",
      "",
      "Options:",
      "  --history       Also search the historical archive (plan/evidence, research, releases, legacy memory)",
      "  --lex           Force fast keyword (BM25) search",
      "  --vec           Force vector similarity search (requires npm run docs:embed)",
      "  --query         Force full hybrid search with reranking (default when embeddings exist)",
      "  -n, --limit <n> Maximum results (1-50, default 5)",
      "  --json          Output raw JSON hits",
      "  --no-refresh    Skip the quick index refresh before searching",
      "  --embed         Build optional local embeddings (used by npm run docs:embed)",
      "  --current-only  With --embed, embed only the current collection (~6s)",
      "  -h, --help      Show this help",
    ].join("\n"),
  );
}

function main(): void {
  const opts = parseDocsSearchArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const root = findRepoRoot(process.cwd());
  const qmdBin = resolveQmdBinary();

  if (opts.embed) {
    if (!qmdBin) {
      console.error("QMD is not installed. Run: npm install -g @tobilu/qmd");
      process.exit(1);
    }
    execFileSync(qmdBin, ["update"], { cwd: root, stdio: "inherit" });
    const collections = opts.currentOnly ? ["current"] : ["current", "history"];
    for (const collection of collections) {
      console.log(`Embedding collection "${collection}"...`);
      execFileSync(qmdBin, ["embed", "-c", collection], { cwd: root, stdio: "inherit" });
    }
    return;
  }

  if (!opts.query) {
    printHelp();
    process.exit(1);
  }

  if (!qmdBin) {
    console.error(buildMissingQmdNotice(opts.query, opts.history));
    console.error("");
    runRgFallback(root, opts.query, opts.history, opts.limit);
    return;
  }

  if (!opts.noRefresh) {
    execFileSync(qmdBin, ["update"], { cwd: root, stdio: ["ignore", "ignore", "ignore"] });
  }

  const statusOutput = execFileSync(qmdBin, ["status"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const embeddingsPresent = hasEmbeddedVectors(statusOutput);
  const command = resolveQmdCommand(opts.mode, embeddingsPresent);

  if (opts.mode !== "auto" && opts.mode !== "lex" && !embeddingsPresent) {
    console.error("No local embeddings yet; falling back to keyword search. Run npm run docs:embed to enable meaning-based search.");
  }

  const primaryArgs = buildQmdArgs({
    command,
    query: opts.query,
    limit: opts.limit,
    history: opts.history,
  });
  let hits = runQmdJson(qmdBin, root, primaryArgs);

  if (hits.length === 0 && command === "search") {
    const fallbackQuery = buildKeywordFallbackQuery(opts.query);
    if (fallbackQuery) {
      hits = runQmdJson(
        qmdBin,
        root,
        buildQmdArgs({ command: "search", query: fallbackQuery, limit: opts.limit, history: opts.history }),
      );
    }
  }

  if (opts.json) {
    console.log(JSON.stringify(hits, null, 2));
    return;
  }

  if (hits.length === 0) {
    console.log(
      opts.history
        ? "No matches found in current or history docs."
        : "No matches found in current docs. Try rephrasing or add --history.",
    );
    return;
  }

  console.log(hits.map(formatQmdHit).join("\n\n"));
}

main();
