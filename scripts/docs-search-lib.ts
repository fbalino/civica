/**
 * Pure decision helpers for `scripts/docs-search.ts` (Civica's project-local
 * QMD documentation search wrapper).
 *
 * Kept free of I/O so every routing, isolation, ranking, refresh, fallback,
 * and formatting decision can be unit-tested cleanly.
 */

export type SearchMode = "auto" | "lex" | "fast" | "vec" | "query";
export type ResolvedQmdCommand = "search" | "vsearch" | "query";

export interface ParsedDocsSearchArgs {
  query: string;
  history: boolean;
  mode: SearchMode;
  limit: number;
  json: boolean;
  noRefresh: boolean;
  embed: boolean;
  currentOnly: boolean;
  help: boolean;
}

export interface QmdSearchHit {
  docid?: string;
  score?: number;
  file: string;
  line?: number;
  title?: string;
  context?: string;
  snippet?: string;
}

export interface IndexedTextDoc {
  file: string;
  content: string;
}

export interface Bm25RankedHit {
  file: string;
  score: number;
  line: number;
  snippet: string;
}

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 50;
const RRF_K = 20;
const BM25_K1 = 1.2;
const BM25_B = 0.75;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "before", "but", "by", "can",
  "did", "do", "does", "don", "for", "from", "gets", "how", "i", "if", "in",
  "instead", "into", "is", "it", "its", "may", "more", "must", "no", "not", "of",
  "on", "or", "our", "out", "over", "should", "some", "someone", "t", "that",
  "the", "their", "them", "they", "this", "to", "us", "vs", "we", "what",
  "when", "where", "which", "while", "who", "why", "with", "without",
]);

const CURRENT_EXACT_FILES = new Set([
  "AGENTS.md",
  "DESIGN.md",
  "README.md",
  "data/migrations/README.md",
  "plan/current-handoff.md",
  "plan/2026-12-25-overhaul-plan.md",
  "public/engravings/README.md",
  "public/fonts/README.md",
  "scripts/data/README.md",
]);

const HISTORY_EXACT_FILES = new Set([
  "data/migrations/CHANGELOG.md",
  "docs/future-proposals.md",
  "docs/v2-future-proposals.md",
  "docs/phase-5-10-deployment-plan.md",
  "docs/taxonomy-v2-gap-analysis.md",
]);

export function parseDocsSearchArgs(argv: readonly string[]): ParsedDocsSearchArgs {
  const parsed: ParsedDocsSearchArgs = {
    query: "",
    history: false,
    mode: "auto",
    limit: DEFAULT_LIMIT,
    json: false,
    noRefresh: false,
    embed: false,
    currentOnly: false,
    help: false,
  };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--help" || arg === "-h") {
      parsed.help = true;
    } else if (arg === "--history") {
      parsed.history = true;
    } else if (arg === "--json") {
      parsed.json = true;
    } else if (arg === "--no-refresh") {
      parsed.noRefresh = true;
    } else if (arg === "--embed") {
      parsed.embed = true;
    } else if (arg === "--current-only") {
      parsed.currentOnly = true;
    } else if (arg === "--lex") {
      parsed.mode = "lex";
    } else if (arg === "--fast" || arg === "--no-rerank") {
      parsed.mode = "fast";
    } else if (arg === "--vec") {
      parsed.mode = "vec";
    } else if (arg === "--query") {
      parsed.mode = "query";
    } else if (arg.startsWith("--mode=")) {
      const value = arg.slice("--mode=".length);
      if (value !== "auto" && value !== "lex" && value !== "fast" && value !== "vec" && value !== "query") {
        throw new Error(`Unknown mode "${value}". Use auto, lex, fast, vec, or query.`);
      }
      parsed.mode = value;
    } else if (arg === "-n" || arg === "--limit") {
      const next = argv[i + 1];
      if (!next) throw new Error(`${arg} expects a positive integer.`);
      parsed.limit = parseLimit(next);
      i += 1;
    } else if (arg.startsWith("--limit=")) {
      parsed.limit = parseLimit(arg.slice("--limit=".length));
    } else if (arg === "--index" || arg.startsWith("--index=")) {
      throw new Error("Custom --index is blocked: docs:search only uses this checkout's .qmd/index.yml.");
    } else if (arg === "--") {
      positional.push(...argv.slice(i + 1));
      break;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  parsed.query = positional.join(" ").trim();
  return parsed;
}

function parseLimit(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
    throw new Error(`Limit must be an integer between 1 and ${MAX_LIMIT} (got "${raw}").`);
  }
  return n;
}

/** Parses `Vectors:  2221 embedded` from `qmd status`. */
export function hasEmbeddedVectors(statusOutput: string): boolean {
  const match = statusOutput.match(/^\s*Vectors:\s+(\d+)\s+embedded/m);
  if (!match) return false;
  return Number(match[1]) > 0;
}

/** Counts new + updated docs inside the `current` section of `qmd update` output. */
export function parseCurrentCollectionChanges(updateOutput: string): number {
  const section = updateOutput.match(/\[\d+\/\d+\]\s+current\b[\s\S]*?Indexed:\s+(\d+)\s+new,\s+(\d+)\s+updated/);
  if (!section) return 0;
  return Number(section[1]) + Number(section[2]);
}

/** Decides whether to run `qmd embed -c current` before searching. */
export function shouldRefreshCurrentEmbeddings(
  embeddingsPresent: boolean,
  currentChanges: number,
  noRefresh: boolean,
): boolean {
  return !noRefresh && embeddingsPresent && currentChanges > 0;
}

/**
 * Picks the QMD subcommand when embeddings exist.
 * Benchmark winner (46 questions: 36 tuned + 10 untouched, 54 current files):
 *   - auto/query: RRF(BM25, qmd query)       -> 50% H@1, 80% H@3, 91% H@5, 0.67 MRR (~2.3 s)
 *   - fast:       RRF(BM25, qmd --no-rerank) -> 46% H@1, 80% H@3, 89% H@5, 0.63 MRR (~0.65 s)
 *   - lex / no embeddings: local Okapi BM25  -> 54% H@1, 67% H@3, 72% H@5, 0.61 MRR (~10 ms)
 */
export function resolveQmdCommand(
  requestedMode: SearchMode,
  embeddingsPresent: boolean,
): ResolvedQmdCommand {
  if (requestedMode === "lex") return "search";
  if (!embeddingsPresent) return "search";
  if (requestedMode === "vec") return "vsearch";
  return "query";
}

/** Builds QMD CLI args, always pinning explicit Civica collections and never passing --index. */
export function buildQmdArgs(input: {
  command: ResolvedQmdCommand;
  query: string;
  limit: number;
  history: boolean;
  noRerank?: boolean;
}): string[] {
  const args: string[] = [input.command];
  if (input.command === "query" && input.noRerank) args.push("--no-rerank");
  args.push(input.query, "--format", "json", "-n", String(input.limit), "-c", "current");
  if (input.history) args.push("-c", "history");
  return args;
}

/** Extracts unique search terms suitable for BM25 and keyword fallback. */
export function extractKeywordTerms(query: string): string[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
  return [...new Set(tokens)];
}

/** Tokenizes text consistently for Okapi BM25 scoring. */
function tokenizeForBm25(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function findBestMatchingLine(content: string, queryTerms: readonly string[]): { line: number; snippet: string } {
  const lines = content.split(/\r?\n/);
  let bestLine = 1;
  let bestHits = -1;
  let bestText = "";

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i]!;
    if (!raw.trim()) continue;
    const lower = raw.toLowerCase();
    let hits = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestLine = i + 1;
      bestText = raw.trim();
    }
  }
  return { line: bestLine, snippet: bestText };
}

/**
 * Ranks Markdown documents using textbook Okapi BM25 (k1=1.2, b=0.75).
 * Length normalization stops long runbooks from crowding out concise guides
 * and outperformed both raw `rg` and QMD's OR-keyword search on both splits.
 */
export function rankDocumentsBm25(
  docs: readonly IndexedTextDoc[],
  query: string,
  limit = DEFAULT_LIMIT,
): Bm25RankedHit[] {
  const qTerms = extractKeywordTerms(query);
  if (qTerms.length === 0 || docs.length === 0) return [];

  const tokenized = docs.map((doc) => {
    const tokens = tokenizeForBm25(doc.content);
    const tf = new Map<string, number>();
    for (const token of tokens) tf.set(token, (tf.get(token) ?? 0) + 1);
    return { doc, len: tokens.length, tf };
  });

  const N = tokenized.length;
  const avgdl = tokenized.reduce((sum, entry) => sum + entry.len, 0) / N || 1;
  const df = new Map<string, number>();
  for (const entry of tokenized) {
    for (const term of qTerms) {
      if (entry.tf.has(term)) df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const scored: Bm25RankedHit[] = [];
  for (const entry of tokenized) {
    let score = 0;
    for (const term of qTerms) {
      const freq = entry.tf.get(term) ?? 0;
      if (freq === 0) continue;
      const docFreq = df.get(term) ?? 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const denom = freq + BM25_K1 * (1 - BM25_B + BM25_B * (entry.len / avgdl));
      score += idf * ((freq * (BM25_K1 + 1)) / denom);
    }
    if (score > 0) {
      const best = findBestMatchingLine(entry.doc.content, qTerms);
      scored.push({ file: entry.doc.file, score, line: best.line, snippet: best.snippet });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.file.localeCompare(b.file))
    .slice(0, limit);
}

/**
 * Joins a keyword ranking (BM25) with a semantic ranking (QMD) via Reciprocal
 * Rank Fusion (`sum(1 / (k + rank))`), keeping QMD's line/context/snippet when
 * present and normalizing the top fused score to 1.0 for readable display.
 */
export function fuseRankingsRrf(
  bm25Hits: readonly Bm25RankedHit[],
  qmdHits: readonly QmdSearchHit[],
  limit = DEFAULT_LIMIT,
  k = RRF_K,
): QmdSearchHit[] {
  const scores = new Map<string, number>();
  const qmdByFile = new Map<string, QmdSearchHit>();
  const bm25ByFile = new Map<string, Bm25RankedHit>();

  bm25Hits.forEach((hit, idx) => {
    scores.set(hit.file, (scores.get(hit.file) ?? 0) + 1 / (k + idx + 1));
    if (!bm25ByFile.has(hit.file)) bm25ByFile.set(hit.file, hit);
  });
  qmdHits.forEach((hit, idx) => {
    const { path } = parseQmdVirtualFile(hit.file);
    scores.set(path, (scores.get(path) ?? 0) + 1 / (k + idx + 1));
    if (!qmdByFile.has(path)) qmdByFile.set(path, hit);
  });

  const sorted = [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit);

  const maxPossible = 2 / (k + 1);
  return sorted.map(([file, rrfScore]) => {
    const q = qmdByFile.get(file);
    const b = bm25ByFile.get(file);
    const normalizedScore = Math.min(1, rrfScore / maxPossible);
    if (q) {
      return { ...q, score: normalizedScore };
    }
    const collection = isHistoryDocPath(file) ? "history" : "current";
    return {
      file: `qmd://${collection}/${file}`,
      line: b?.line,
      score: normalizedScore,
      snippet: b?.snippet,
    };
  });
}

/** Orders candidate `qmd` binaries so parent `node_modules/.bin/qmd` shims never shadow a global install. */
export function orderQmdCandidates(candidates: readonly string[], pathSep = "/"): string[] {
  const isNodeModulesBin = (entry: string) =>
    entry.includes(`${pathSep}node_modules${pathSep}.bin${pathSep}`);
  const unique = [...new Set(candidates)];
  return [
    ...unique.filter((c) => !isNodeModulesBin(c)),
    ...unique.filter((c) => isNodeModulesBin(c)),
  ];
}

export function parseQmdVirtualFile(file: string): { collection: string; path: string } {
  const match = file.match(/^qmd:\/\/([^/]+)\/(.+)$/);
  if (!match) return { collection: "current", path: file };
  return { collection: match[1]!, path: match[2]! };
}

/** Keeps the most specific context line QMD attached (ignoring global/root boilerplate). */
export function selectDisplayContext(rawContext?: string): string {
  if (!rawContext) return "";
  const parts = rawContext
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

/** Strips QMD's unified-diff header line and trims whitespace for compact display. */
export function cleanSnippet(rawSnippet?: string, maxLines = 3): string {
  if (!rawSnippet) return "";
  const lines = rawSnippet
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("@@ "))
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);
  return lines.slice(0, maxLines).join("\n");
}

export function formatQmdHit(hit: QmdSearchHit): string {
  const { collection, path } = parseQmdVirtualFile(hit.file);
  const location = hit.line ? `${path}:${hit.line}` : path;
  const tag = collection === "history" ? " [history]" : "";
  const score = typeof hit.score === "number" ? ` (${Math.round(hit.score * 100)}%)` : "";
  const context = selectDisplayContext(hit.context);
  const header = `${location}${tag}${score}`;
  const contextLine = context ? `  ${context}` : "";
  const snippet = cleanSnippet(hit.snippet)
    .split("\n")
    .map((line) => `  > ${line.trim()}`)
    .join("\n");
  return [header, contextLine, snippet].filter(Boolean).join("\n");
}

/** Mirrors `.qmd/index.yml`'s `current` collection (54 files). */
export function isCurrentDocPath(relPath: string): boolean {
  if (CURRENT_EXACT_FILES.has(relPath)) return true;
  if (relPath.startsWith("content/") && relPath.endsWith(".md")) return true;
  if (/^data\/[^/]+\.md$/.test(relPath)) return true;
  if (relPath.startsWith("docs/") && relPath.endsWith(".md")) {
    if (relPath === "docs/agent-context/search.md") return false;
    if (relPath.startsWith("docs/agent-context/legacy-memory/")) return false;
    if (relPath.startsWith("docs/archive/")) return false;
    if (HISTORY_EXACT_FILES.has(relPath)) return false;
    return true;
  }
  return false;
}

/** Mirrors `.qmd/index.yml`'s `history` collection (792 files). */
export function isHistoryDocPath(relPath: string): boolean {
  if (CURRENT_EXACT_FILES.has(relPath)) return false;
  if (HISTORY_EXACT_FILES.has(relPath)) return true;
  if (!relPath.endsWith(".md")) return false;
  if (relPath.startsWith("plan/")) return true;
  if (relPath.startsWith("data/releases/")) return true;
  if (relPath.startsWith("docs/agent-context/legacy-memory/")) return true;
  if (relPath.startsWith("docs/archive/")) return true;
  return false;
}

export function buildMissingQmdNotice(query: string, history: boolean): string {
  const safeQuery = query || "<query>";
  const scope = history ? "current and history docs" : "current docs";
  return [
    "QMD is not installed on this machine, so docs:search is using local BM25 keyword search.",
    "To install QMD locally: npm install -g @tobilu/qmd",
    "Optional (enables meaning-based search, ~44s once): npm run docs:embed",
    `Direct ripgrep alternative for ${scope}: rg -n -i -- "${extractKeywordTerms(safeQuery).join("|") || safeQuery}" ${history ? "AGENTS.md DESIGN.md README.md content data docs plan" : "AGENTS.md DESIGN.md README.md content data/migrations/README.md docs plan/current-handoff.md plan/2026-12-25-overhaul-plan.md"}`,
  ].join("\n");
}
