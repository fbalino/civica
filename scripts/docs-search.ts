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
 *   npm run docs:search -- --fast "where are restricted downloads cached"
 *   npm run docs:search -- --lex "CRON_SECRET"
 *   npm run docs:search -- --vec "practice restoring database"
 *   npm run docs:embed [-- --current-only]
 */

import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  buildMissingQmdNotice,
  buildQmdArgs,
  formatQmdHit,
  fuseRankingsRrf,
  hasEmbeddedVectors,
  isCurrentDocPath,
  isHistoryDocPath,
  orderQmdCandidates,
  parseCurrentCollectionChanges,
  parseDocsSearchArgs,
  rankDocumentsBm25,
  resolveQmdCommand,
  shouldRefreshCurrentEmbeddings,
  type IndexedTextDoc,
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

function loadIndexedDocs(root: string, history: boolean): IndexedTextDoc[] {
  const tracked = execFileSync("git", ["ls-files", "*.md"], {
    cwd: root,
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter((file) => isCurrentDocPath(file) || (history && isHistoryDocPath(file)));

  return tracked.flatMap((file) => {
    try {
      return [{ file, content: readFileSync(path.join(root, file), "utf8") }];
    } catch {
      return [];
    }
  });
}

function bm25ToQmdHits(hits: ReturnType<typeof rankDocumentsBm25>): QmdSearchHit[] {
  const maxScore = hits[0]?.score || 1;
  return hits.map((hit) => ({
    file: `qmd://${isHistoryDocPath(hit.file) ? "history" : "current"}/${hit.file}`,
    line: hit.line,
    score: hit.score / maxScore,
    snippet: hit.snippet,
  }));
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

function printHits(hits: QmdSearchHit[], json: boolean, history: boolean): void {
  if (json) {
    console.log(JSON.stringify(hits, null, 2));
    return;
  }
  if (hits.length === 0) {
    console.log(
      history
        ? "No matches found in current or history docs."
        : "No matches found in current docs. Try rephrasing or add --history.",
    );
    return;
  }
  console.log(hits.map(formatQmdHit).join("\n\n"));
}

function printHelp(): void {
  console.log(
    [
      "Usage: npm run docs:search -- [options] \"<question or keywords>\"",
      "",
      "Options:",
      "  --history       Also search the historical archive (finished plans, evidence, research, releases, proposals)",
      "  --fast          Skip LLM reranking (~0.65 s instead of ~2.3 s; RRF of BM25 + hybrid retrieval)",
      "  --lex           Fast keyword-only Okapi BM25 search (~10 ms)",
      "  --vec           Vector similarity search only (requires npm run docs:embed)",
      "  --query         Force full hybrid + BM25 RRF fusion (default when embeddings exist)",
      "  -n, --limit <n> Maximum results (1-50, default 5)",
      "  --json          Output raw JSON hits",
      "  --no-refresh    Skip refreshing the index and current embeddings before searching",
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

  const docs = loadIndexedDocs(root, opts.history);
  const candidateLimit = Math.max(10, opts.limit * 2);

  if (!qmdBin) {
    console.error(buildMissingQmdNotice(opts.query, opts.history));
    console.error("");
    printHits(bm25ToQmdHits(rankDocumentsBm25(docs, opts.query, opts.limit)), opts.json, opts.history);
    return;
  }

  if (opts.mode === "lex") {
    printHits(bm25ToQmdHits(rankDocumentsBm25(docs, opts.query, opts.limit)), opts.json, opts.history);
    return;
  }

  let currentChanges = 0;
  if (!opts.noRefresh) {
    const updateOut = execFileSync(qmdBin, ["update"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    currentChanges = parseCurrentCollectionChanges(updateOut);
  }

  const statusOutput = execFileSync(qmdBin, ["status"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const embeddingsPresent = hasEmbeddedVectors(statusOutput);

  if (shouldRefreshCurrentEmbeddings(embeddingsPresent, currentChanges, opts.noRefresh)) {
    console.error(`Refreshing embeddings for ${currentChanges} changed current doc(s)...`);
    execFileSync(qmdBin, ["embed", "-c", "current"], {
      cwd: root,
      stdio: ["ignore", "ignore", "ignore"],
    });
  }

  if (!embeddingsPresent) {
    if (opts.mode !== "auto") {
      console.error("No local embeddings yet; using local BM25 keyword search. Run npm run docs:embed to enable meaning-based search.");
    }
    printHits(bm25ToQmdHits(rankDocumentsBm25(docs, opts.query, opts.limit)), opts.json, opts.history);
    return;
  }

  const command = resolveQmdCommand(opts.mode, embeddingsPresent);
  const bm25Hits = rankDocumentsBm25(docs, opts.query, candidateLimit);
  const qmdHits = runQmdJson(
    qmdBin,
    root,
    buildQmdArgs({
      command,
      query: opts.query,
      limit: candidateLimit,
      history: opts.history,
      noRerank: opts.mode === "fast",
    }),
  );

  const hits = opts.mode === "vec"
    ? qmdHits.slice(0, opts.limit)
    : fuseRankingsRrf(bm25Hits, qmdHits, opts.limit);

  printHits(hits, opts.json, opts.history);
}

main();
