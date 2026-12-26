/**
 * Benchmark retrieval quality and latency for Civica's documentation search.
 * Reports tuned (36 questions) and untouched (10 held-out questions) separately.
 *
 * Run with:
 *   npm run docs:search:benchmark
 *   npm run docs:search:benchmark -- --modes=bm25,rg,query,rrf
 */

import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync } from "node:fs";
import path from "node:path";

import {
  extractKeywordTerms,
  fuseRankingsRrf,
  isCurrentDocPath,
  orderQmdCandidates,
  rankDocumentsBm25,
  type IndexedTextDoc,
  type QmdSearchHit,
} from "./docs-search-lib";

type Split = "tuned" | "untouched";
type Mode = "bm25" | "rg" | "search" | "vsearch" | "fast" | "query" | "rrf";

interface BenchmarkCase {
  id: string;
  category: string;
  query: string;
  expected: string;
}

interface CaseResult {
  id: string;
  split: Split;
  expected: string;
  hits: string[];
  rank: number | null;
  ms: number;
}

const ROOT = process.cwd();

function resolveQmdBinary(): string {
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
    if (spawnSync(candidate, ["--version"], { stdio: "ignore", timeout: 5000 }).status === 0) {
      return candidate;
    }
  }
  throw new Error("No working qmd binary found on PATH");
}

const QMD_BIN = resolveQmdBinary();

function normalizeQmdPath(file: string): string {
  return file.replace(/^qmd:\/\/[^/]+\//, "");
}

function loadCurrentDocs(): IndexedTextDoc[] {
  const files = execFileSync("git", ["ls-files", "*.md"], { cwd: ROOT, encoding: "utf8" })
    .split(/\r?\n/)
    .filter(isCurrentDocPath);
  return files.map((file) => ({ file, content: readFileSync(path.join(ROOT, file), "utf8") }));
}

function runQmd(args: string[]): { hits: QmdSearchHit[]; ms: number } {
  const start = performance.now();
  const raw = execFileSync(QMD_BIN, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 10 * 1024 * 1024,
    timeout: 120_000,
  }).trim();
  const ms = performance.now() - start;
  if (!raw || raw === "[]") return { hits: [], ms };
  return { hits: JSON.parse(raw) as QmdSearchHit[], ms };
}

function runRg(query: string, files: string[]): { hits: string[]; ms: number } {
  const terms = extractKeywordTerms(query);
  const start = performance.now();
  if (terms.length === 0) return { hits: [], ms: performance.now() - start };
  const pattern = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const counts = new Map<string, { termSet: Set<string>; matches: number }>();
  try {
    const out = execFileSync(
      "rg",
      ["--no-heading", "--color=never", "-i", "-o", pattern, ...files],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 20 * 1024 * 1024 },
    );
    for (const line of out.split(/\r?\n/)) {
      const idx = line.indexOf(":");
      if (idx <= 0) continue;
      const file = line.slice(0, idx);
      const token = line.slice(idx + 1).toLowerCase();
      let entry = counts.get(file);
      if (!entry) {
        entry = { termSet: new Set(), matches: 0 };
        counts.set(file, entry);
      }
      entry.termSet.add(token);
      entry.matches += 1;
    }
  } catch (err: unknown) {
    if ((err as { status?: number })?.status !== 1) throw err;
  }
  const ranked = [...counts.entries()]
    .sort((a, b) => b[1].termSet.size - a[1].termSet.size || b[1].matches - a[1].matches || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([file]) => file);
  return { hits: ranked, ms: performance.now() - start };
}

function summarize(rows: CaseResult[]) {
  const n = rows.length;
  const hitAt = (k: number) => rows.filter((r) => r.rank !== null && r.rank <= k).length;
  const mrr = rows.reduce((acc, r) => acc + (r.rank ? 1 / r.rank : 0), 0) / n;
  const medMs = Math.round(rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(n / 2)] ?? 0);
  const pct = (c: number) => `${c}/${n} (${Math.round((c / n) * 100)}%)`;
  return `| ${pct(hitAt(1))} | ${pct(hitAt(3))} | ${pct(hitAt(5))} | ${mrr.toFixed(2)} | ${medMs} |`;
}

function main() {
  const modeArg = process.argv.find((a) => a.startsWith("--modes="));
  const modes = (modeArg ? modeArg.slice("--modes=".length).split(",") : ["bm25", "rg", "fast", "query", "rrf"]) as Mode[];
  const tuned = JSON.parse(readFileSync(path.join(ROOT, "scripts/docs-search-benchmark.json"), "utf8")) as BenchmarkCase[];
  const untouched = JSON.parse(readFileSync(path.join(ROOT, "scripts/docs-search-untouched.json"), "utf8")) as BenchmarkCase[];
  const docs = loadCurrentDocs();
  const files = docs.map((d) => d.file);
  const cases = [
    ...tuned.map((c) => ({ ...c, split: "tuned" as Split })),
    ...untouched.map((c) => ({ ...c, split: "untouched" as Split })),
  ];

  console.log(`Loaded ${tuned.length} tuned + ${untouched.length} untouched questions (${docs.length} current docs).`);

  for (const mode of modes) {
    const results: CaseResult[] = [];
    for (const c of cases) {
      let hits: string[] = [];
      let ms = 0;
      if (mode === "bm25") {
        const start = performance.now();
        hits = rankDocumentsBm25(docs, c.query, 5).map((h) => h.file);
        ms = performance.now() - start;
      } else if (mode === "rg") {
        const run = runRg(c.query, files);
        hits = run.hits;
        ms = run.ms;
      } else if (mode === "search") {
        const run = runQmd(["search", c.query, "--format", "json", "-n", "5", "-c", "current"]);
        hits = run.hits.map((h) => normalizeQmdPath(h.file));
        ms = run.ms;
      } else if (mode === "vsearch") {
        const run = runQmd(["vsearch", c.query, "--format", "json", "-n", "5", "-c", "current"]);
        hits = run.hits.map((h) => normalizeQmdPath(h.file));
        ms = run.ms;
      } else if (mode === "fast") {
        const start = performance.now();
        const bm25 = rankDocumentsBm25(docs, c.query, 10);
        const q = runQmd(["query", "--no-rerank", c.query, "--format", "json", "-n", "10", "-c", "current"]);
        hits = fuseRankingsRrf(bm25, q.hits, 5).map((h) => normalizeQmdPath(h.file));
        ms = performance.now() - start;
      } else if (mode === "query") {
        const run = runQmd(["query", c.query, "--format", "json", "-n", "5", "-c", "current"]);
        hits = run.hits.map((h) => normalizeQmdPath(h.file));
        ms = run.ms;
      } else if (mode === "rrf") {
        const start = performance.now();
        const bm25 = rankDocumentsBm25(docs, c.query, 10);
        const q = runQmd(["query", c.query, "--format", "json", "-n", "10", "-c", "current"]);
        hits = fuseRankingsRrf(bm25, q.hits, 5).map((h) => normalizeQmdPath(h.file));
        ms = performance.now() - start;
      }
      const idx = hits.indexOf(c.expected);
      results.push({ id: c.id, split: c.split, expected: c.expected, hits, rank: idx >= 0 ? idx + 1 : null, ms });
    }

    console.log(`\n### ${mode}`);
    console.log("| Split | Hit@1 | Hit@3 | Hit@5 | MRR | Med ms |");
    console.log("| --- | ---: | ---: | ---: | ---: | ---: |");
    for (const split of ["tuned", "untouched"] as Split[]) {
      console.log(`| ${split} ${summarize(results.filter((r) => r.split === split))}`);
    }
    console.log(`| all ${summarize(results)}`);
  }
}

main();
