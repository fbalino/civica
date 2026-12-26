/**
 * Pure decision helpers for `scripts/docs-search.ts` (Civica's project-local
 * QMD documentation search wrapper).
 *
 * Kept free of I/O so every routing, isolation, fallback, and formatting
 * decision can be unit-tested cleanly.
 */

export type SearchMode = "auto" | "lex" | "vec" | "query";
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

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 50;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "before", "but", "by", "can",
  "did", "do", "does", "don", "for", "from", "gets", "how", "i", "if", "in",
  "instead", "into", "is", "it", "its", "more", "must", "no", "not", "of",
  "on", "or", "our", "out", "over", "should", "some", "someone", "t", "that",
  "the", "their", "them", "they", "this", "to", "us", "vs", "we", "what",
  "when", "where", "which", "while", "who", "why", "with", "without",
]);

const CURRENT_EXACT_FILES = new Set([
  "AGENTS.md",
  "DESIGN.md",
  "README.md",
  "plan/MODERNIZATION-PLAN.md",
  "plan/current-handoff.md",
  "plan/2026-12-25-overhaul-plan.md",
  "public/engravings/README.md",
  "public/fonts/README.md",
  "scripts/data/README.md",
  "src/lib/factbook/reconcile/SURFACE-INVENTORY.md",
]);

const HISTORY_EXACT_FILES = new Set([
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
    } else if (arg === "--vec") {
      parsed.mode = "vec";
    } else if (arg === "--query") {
      parsed.mode = "query";
    } else if (arg.startsWith("--mode=")) {
      const value = arg.slice("--mode=".length);
      if (value !== "auto" && value !== "lex" && value !== "vec" && value !== "query") {
        throw new Error(`Unknown mode "${value}". Use auto, lex, vec, or query.`);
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

/**
 * Picks the QMD subcommand.
 *
 * Benchmark winner (36 questions on current docs):
 *   - qmd query   (hybrid + expansion + rerank): 81% Hit@3, 89% Hit@5, 0.57 MRR
 *   - qmd vsearch (vector only):                 69% Hit@3, 72% Hit@5, 0.53 MRR
 *   - qmd search  (BM25 raw):                    22% Hit@3, 22% Hit@5, 0.22 MRR
 *
 * Falls back to `search` when embeddings are absent (fresh clone / CI).
 */
export function resolveQmdCommand(
  requestedMode: SearchMode,
  embeddingsPresent: boolean,
): ResolvedQmdCommand {
  if (requestedMode === "lex") return "search";
  if (requestedMode === "vec") return embeddingsPresent ? "vsearch" : "search";
  if (requestedMode === "query") return embeddingsPresent ? "query" : "search";
  return embeddingsPresent ? "query" : "search";
}

/** Builds QMD CLI args, always pinning explicit Civica collections and never passing --index. */
export function buildQmdArgs(input: {
  command: ResolvedQmdCommand;
  query: string;
  limit: number;
  history: boolean;
}): string[] {
  const args = [input.command, input.query, "--format", "json", "-n", String(input.limit), "-c", "current"];
  if (input.history) args.push("-c", "history");
  return args;
}

/** Extracts unique search terms suitable for OR-style keyword fallback. */
export function extractKeywordTerms(query: string): string[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
  return [...new Set(tokens)];
}

/** Builds an FTS5 OR fallback query when a strict BM25 natural-language query returns zero hits. */
export function buildKeywordFallbackQuery(query: string): string | null {
  const terms = extractKeywordTerms(query);
  if (terms.length < 2) return null;
  return terms.join(" OR ");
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

/** Mirrors `.qmd/index.yml`'s `current` collection for the `rg` fallback when QMD is absent. */
export function isCurrentDocPath(relPath: string): boolean {
  if (CURRENT_EXACT_FILES.has(relPath)) return true;
  if (relPath.startsWith("content/") && relPath.endsWith(".md")) return true;
  if (/^data\/[^/]+\.md$/.test(relPath)) return true;
  if (/^data\/migrations\/[^/]+\.md$/.test(relPath)) return true;
  if (relPath.startsWith("docs/") && relPath.endsWith(".md")) {
    if (relPath.startsWith("docs/agent-context/legacy-memory/")) return false;
    if (relPath.startsWith("docs/archive/")) return false;
    if (HISTORY_EXACT_FILES.has(relPath)) return false;
    return true;
  }
  return false;
}

/** Mirrors `.qmd/index.yml`'s `history` collection for the `rg` fallback. */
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
    "QMD is not installed on this machine, so docs:search is falling back to ripgrep (keyword-only).",
    "To install QMD locally: npm install -g @tobilu/qmd",
    "Optional (enables meaning-based search, ~44s once): npm run docs:embed",
    `Direct fallback for ${scope}: rg -n -i -- "${extractKeywordTerms(safeQuery).join("|") || safeQuery}" ${history ? "AGENTS.md DESIGN.md README.md content data docs plan" : "AGENTS.md DESIGN.md README.md content data docs plan/MODERNIZATION-PLAN.md plan/current-handoff.md plan/2026-12-25-overhaul-plan.md"}`,
  ].join("\n");
}
