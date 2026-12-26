# Searching the documentation

Use this when you do not already know which Markdown file holds a rule, contract, or decision. If you already know an exact symbol or phrase, plain `rg` is faster (~8 ms).

## Commands

- Current docs (default): `npm run docs:search -- "how are pages cached"`
- Include the historical archive: `npm run docs:search -- --history "revalidate = 0"`
- Force fast keyword search (~130 ms): `npm run docs:search -- --lex "revalidatePath"`
- Force vector-only search (~2 s): `npm run docs:search -- --vec "restore database drill"`
- Build optional local embeddings (~44 s once): `npm run docs:embed` (add `-- --current-only` for ~6 s)
- Structured output for tools: add `--json`; cap results with `-n <1-50>` (default 5).

## Scope and isolation

This checkout keeps its own index in `.qmd/index.yml` (tracked) and `.qmd/index.sqlite` (gitignored), so every Git worktree searches its own files and never reads any global or private QMD index. The script refuses `--index` and fails if `.qmd/index.yml` is missing.

- `current` (55 files, default): `AGENTS.md`, `DESIGN.md`, `README.md`, `content/`, `data/*.md`, `data/migrations/`, `docs/` (excluding archive and legacy memory), and the three active plan files (`MODERNIZATION-PLAN.md`, `current-handoff.md`, `2026-12-25-overhaul-plan.md`).
- `history` (788 files, `--history` only): `plan/evidence/`, `plan/research/`, dated plans, `data/releases/`, `docs/archive/`, `docs/agent-context/legacy-memory/`, `docs/phase-5-10-deployment-plan.md`, and `docs/taxonomy-v2-gap-analysis.md`.

## Reading results

Each result prints `path:line`, a `[history]` tag when from the archive, a score percentage, the folder's short context, and a short excerpt. Always open the cited file before relying on a claim — excerpts are only leads, and `[history]` entries are not current authority.

## Refreshing and modes

Every search refreshes `.qmd/index.sqlite` first (~0.2 s when files are unchanged; pass `--no-refresh` to skip). When embeddings exist, `auto` runs `qmd query` (hybrid + rerank: 81% Hit@3, 89% Hit@5, ~3.8 s). Without embeddings, it runs BM25 keyword search (with an automatic `OR` retry when a full question returns nothing).

## Limits

- If QMD is not installed (`npm install -g @tobilu/qmd`), `docs:search` prints install guidance and falls back to `rg` over the same collection scope.
- Embeddings are optional and local-only; CI and fresh clones run without them.
- In our 36-question benchmark (`npm run docs:search:benchmark`), plain `rg` beat `qmd query` at Hit@1 on exact direct queries (75% vs 58%, 8 ms vs 3.8 s), while `qmd query` won heavily on paraphrases (86% vs 36% Hit@5) and overall Hit@3/Hit@5.
- Mixing `history` into searches drops Hit@1 sharply on superseded topics, so keep `--history` off unless you are specifically checking past records.
