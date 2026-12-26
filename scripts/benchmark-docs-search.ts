/**
 * Benchmark retrieval quality and latency for Civica's documentation search.
 *
 * Compares:
 *   - qmd search   (BM25 keywords)
 *   - qmd vsearch  (vector similarity)
 *   - qmd query    (full hybrid with expansion + reranking)
 *   - rg           (plain ripgrep matching any significant query word, ranked by hit count)
 *
 * Run with:
 *   npx tsx scripts/benchmark-docs-search.ts
 *   npx tsx scripts/benchmark-docs-search.ts --modes=search,vsearch,rg
 */

import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync } from "node:fs";
import path from "node:path";

type Category = "direct" | "paraphrase" | "history-trap";
type Mode = "search" | "vsearch" | "query" | "rg";

function resolveQmdBinary(): string {
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const seen = new Set<string>();
  const candidates: string[] = [];
  for (const dir of dirs) {
    const candidate = path.join(dir, "qmd");
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    try {
      accessSync(candidate, constants.X_OK);
      candidates.push(candidate);
    } catch {
      // Not present or not executable in this PATH directory.
    }
  }
  const ordered = [
    ...candidates.filter((c) => !c.includes(`${path.sep}node_modules${path.sep}.bin${path.sep}`)),
    ...candidates.filter((c) => c.includes(`${path.sep}node_modules${path.sep}.bin${path.sep}`)),
  ];
  for (const candidate of ordered) {
    const probe = spawnSync(candidate, ["--version"], { stdio: "ignore", timeout: 5000 });
    if (probe.status === 0) return candidate;
  }
  throw new Error("No working qmd binary found on PATH");
}

const QMD_BIN = resolveQmdBinary();

interface BenchmarkCase {
  id: string;
  category: Category;
  query: string;
  expected: string;
  historyConflict?: string;
  rationale: string;
}

interface CaseResult {
  id: string;
  category: Category;
  query: string;
  expected: string;
  hits: string[];
  rank: number | null;
  ms: number;
  error?: string;
}

const ROOT = process.cwd();
const FIXTURE_PATH = path.join(ROOT, "scripts/docs-search-benchmark.json");
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "before", "but", "by", "can",
  "did", "do", "does", "don", "for", "from", "gets", "how", "i", "if", "in",
  "instead", "into", "is", "it", "its", "more", "must", "no", "not", "of",
  "on", "or", "our", "out", "over", "should", "some", "someone", "t", "that",
  "the", "their", "them", "they", "this", "to", "us", "vs", "we", "what",
  "when", "where", "which", "while", "who", "why", "with", "without",
]);

function normalizeQmdPath(file: string): string {
  return file.replace(/^qmd:\/\/[^/]+\//, "");
}

function extractQmdFiles(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.match(/qmd:\/\/\S+/)?.[0])
    .filter((token): token is string => Boolean(token))
    .map(normalizeQmdPath);
}

function getCurrentFiles(): string[] {
  const out = execFileSync(QMD_BIN, ["ls", "current"], { cwd: ROOT, encoding: "utf8" });
  return extractQmdFiles(out);
}

function getHistoryFiles(): string[] {
  const out = execFileSync(QMD_BIN, ["ls", "history"], { cwd: ROOT, encoding: "utf8" });
  return extractQmdFiles(out);
}

function runQmdMode(
  mode: "search" | "vsearch" | "query",
  query: string,
  includeHistory: boolean,
): { hits: string[]; ms: number; error?: string } {
  const args = [mode, query, "--format", "json", "-n", "5", "-c", "current"];
  if (includeHistory) args.push("-c", "history");
  const start = performance.now();
  try {
    const raw = execFileSync(QMD_BIN, args, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 10 * 1024 * 1024,
      timeout: 120_000,
    });
    const ms = performance.now() - start;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === "[]") return { hits: [], ms };
    const parsed = JSON.parse(trimmed) as Array<{ file: string }>;
    const hits = parsed.map((row) => normalizeQmdPath(row.file));
    return { hits, ms };
  } catch (err) {
    const ms = performance.now() - start;
    const message = err instanceof Error ? err.message.split("\n")[0] : String(err);
    return { hits: [], ms, error: message };
  }
}

function extractRgTerms(query: string): string[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
  return [...new Set(tokens)];
}

function runRg(
  query: string,
  files: string[],
): { hits: string[]; ms: number; error?: string } {
  const terms = extractRgTerms(query);
  const start = performance.now();
  if (terms.length === 0) return { hits: [], ms: performance.now() - start };
  const pattern = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const counts = new Map<string, { termSet: Set<string>; matches: number }>();
  try {
    const out = execFileSync(
      "rg",
      ["--no-heading", "--color=never", "-i", "-o", pattern, ...files],
      {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 20 * 1024 * 1024,
      },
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
    const status = (err as { status?: number })?.status;
    if (status !== 1) {
      return { hits: [], ms: performance.now() - start, error: String(err) };
    }
  }
  const ranked = [...counts.entries()]
    .sort((a, b) => b[1].termSet.size - a[1].termSet.size || b[1].matches - a[1].matches || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([file]) => file);
  return { hits: ranked, ms: performance.now() - start };
}

function summarize(results: CaseResult[]) {
  const n = results.length;
  const hitAt = (k: number) => results.filter((r) => r.rank !== null && r.rank <= k).length;
  const mrr = results.reduce((acc, r) => acc + (r.rank ? 1 / r.rank : 0), 0) / n;
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const meanMs = results.reduce((acc, r) => acc + r.ms, 0) / n;
  const medianMs = times[Math.floor(times.length / 2)] ?? 0;
  return {
    n,
    h1: hitAt(1),
    h3: hitAt(3),
    h5: hitAt(5),
    mrr,
    meanMs,
    medianMs,
    totalMs: results.reduce((acc, r) => acc + r.ms, 0),
  };
}

function pct(count: number, total: number): string {
  return `${count}/${total} (${Math.round((count / total) * 100)}%)`;
}

function printSummary(label: string, results: CaseResult[]): void {
  const all = summarize(results);
  console.log(`\n### ${label}`);
  console.log("| Subset | n | Hit@1 | Hit@3 | Hit@5 | MRR | Median ms | Mean ms |");
  console.log("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  console.log(
    `| **All** | ${all.n} | ${pct(all.h1, all.n)} | ${pct(all.h3, all.n)} | ${pct(all.h5, all.n)} | ${all.mrr.toFixed(2)} | ${Math.round(all.medianMs)} | ${Math.round(all.meanMs)} |`,
  );
  for (const cat of ["direct", "paraphrase", "history-trap"] as Category[]) {
    const subset = results.filter((r) => r.category === cat);
    if (subset.length === 0) continue;
    const s = summarize(subset);
    console.log(
      `| ${cat} | ${s.n} | ${pct(s.h1, s.n)} | ${pct(s.h3, s.n)} | ${pct(s.h5, s.n)} | ${s.mrr.toFixed(2)} | ${Math.round(s.medianMs)} | ${Math.round(s.meanMs)} |`,
    );
  }
  const misses = results.filter((r) => r.rank === null || r.rank > 1);
  if (misses.length > 0) {
    const sorted = [...misses].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).reverse().slice(0, 8);
    console.log("Top misses / non-rank-1:");
    for (const m of sorted) {
      console.log(
        `  - ${m.id} (${m.category}) rank=${m.rank ?? "miss"} expected=${m.expected} got=[${m.hits.slice(0, 3).join(", ")}]${m.error ? ` err=${m.error}` : ""}`,
      );
    }
  }
}

function main() {
  const modeArg = process.argv.find((a) => a.startsWith("--modes="));
  const modes = (modeArg ? modeArg.slice("--modes=".length).split(",") : ["search", "vsearch", "query", "rg"]) as Mode[];
  const cases = JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as BenchmarkCase[];
  const currentFiles = getCurrentFiles();
  const allFiles = [...currentFiles, ...getHistoryFiles()];
  const traps = cases.filter((c) => c.category === "history-trap");

  console.log(`Loaded ${cases.length} questions (${currentFiles.length} current files, ${allFiles.length} total indexed files).`);

  for (const mode of modes) {
    const results: CaseResult[] = [];
    for (const c of cases) {
      const run = mode === "rg" ? runRg(c.query, currentFiles) : runQmdMode(mode, c.query, false);
      const idx = run.hits.indexOf(c.expected);
      results.push({
        id: c.id,
        category: c.category,
        query: c.query,
        expected: c.expected,
        hits: run.hits,
        rank: idx >= 0 ? idx + 1 : null,
        ms: run.ms,
        error: run.error,
      });
    }
    printSummary(`${mode} (current only — default)`, results);

    if (process.argv.includes("--with-history")) {
      const trapResults: CaseResult[] = [];
      for (const c of traps) {
        const run = mode === "rg" ? runRg(c.query, allFiles) : runQmdMode(mode, c.query, true);
        const idx = run.hits.indexOf(c.expected);
        trapResults.push({
          id: c.id,
          category: c.category,
          query: c.query,
          expected: c.expected,
          hits: run.hits,
          rank: idx >= 0 ? idx + 1 : null,
          ms: run.ms,
          error: run.error,
        });
      }
      printSummary(`${mode} (current + history — trap check)`, trapResults);
    }
  }
}

main();
