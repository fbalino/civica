# Searching the documentation

Use this when you do not know which Markdown file holds a rule or contract. If you know an exact symbol, plain `rg` is faster (~9 ms).

## Commands

- Current docs (default, ~2.3 s): `npm run docs:search -- "how are pages cached"`
- Faster hybrid (~0.65 s, no rerank): `npm run docs:search -- --fast "where are restricted downloads cached"`
- Keyword-only BM25 (~10 ms): `npm run docs:search -- --lex "sync script database"`
- Include the historical archive: `npm run docs:search -- --history "revalidate = 0"`
- Build optional local embeddings (~44 s once): `npm run docs:embed` (add `-- --current-only` for ~6 s)
- Structured output: add `--json`; cap results with `-n <1-50>` (default 5).

## Scope and isolation

Each worktree uses its own `.qmd/index.yml` (tracked) and `.qmd/index.sqlite` (gitignored), never a global or private QMD index.

- `current` (54 files, default): `AGENTS.md`, `DESIGN.md`, `README.md`, `content/`, `data/*.md`, `data/migrations/README.md`, active `docs/`, `plan/current-handoff.md`, `plan/2026-12-25-overhaul-plan.md`, and asset/source READMEs. Excludes `search.md`, proposals, `data/migrations/CHANGELOG.md`, and finished plans (`plan/MODERNIZATION-PLAN.md`).
- `history` (792 files, `--history` only): `plan/`, `data/releases/`, `data/migrations/CHANGELOG.md`, `docs/archive/`, `docs/agent-context/legacy-memory/`, proposals, `phase-5-10-deployment-plan.md`, and `taxonomy-v2-gap-analysis.md`.

## Refreshing, reading, and measured accuracy

Every search runs `qmd update` (~0.2 s) and refreshes `current` embeddings only when `current` files changed (~1.7 s for 18 docs; pass `--no-refresh` to skip). Always open the cited file — excerpts are leads, and `[history]` results are not current authority.

- **With embeddings (default `auto`):** reciprocal-rank fusion of local BM25 + `qmd query` — 53% Hit@1 / 75% Hit@3 / 89% Hit@5 (tuned, n=36) and 40% / 100% / 100% (untouched, n=10), ~2.3 s median.
- **Without embeddings or QMD:** local Okapi BM25 (~10 ms) — 47% / 61% / 67% (tuned) and 80% / 90% / 90% (untouched). Install QMD with `npm install -g @tobilu/qmd` and run `npm run docs:embed` for paraphrase recall.
