# Civica Agent Context Index

**Last verified:** 2026-12-13

Read `AGENTS.md` before working in this repository.

## Authority and routing

| Need | Authoritative source | Notes |
|---|---|---|
| Project invariants, commands, caching, provenance rules | `AGENTS.md` | Canonical always-loaded rules (`CLAUDE.md` imports it) |
| Which command to run | `docs/commands.md` | Daily work, checks, database, data refreshes, operations |
| Active modernization roadmap | `plan/MODERNIZATION-PLAN.md` | Multi-wave architecture, waterfall, Atlas, UI, and hero-art tracks |
| Current working state and blockers | `plan/current-handoff.md` | Rewritten at milestones; under 150 lines |
| Durable architectural decisions | `docs/decisions/` | Dated ADRs (starting with `ADR-2026-001-modernization-and-rigor-boundary.md`) |
| Design system specification | `DESIGN.md` & `/design-system` | Canonical typography, OKLCH tokens, layout shells, primitives |
| Historical academic-readiness checklist & evidence | `plan/MASTER-CHECKLIST.md`, `plan/DECISIONS.md`, `plan/evidence/` | Historical program archive and evidence trail |
| Live country-data defect ledger | `plan/evidence/EXP-001/civica-data-2026-09-29/README.md` | 73 verified live country-page findings |
| Reimagined country-page & Swiss home mockups | `mockups/` (untracked in main checkout) | Uruguay country direction + Swiss A/B/C home directions |
| Archived legacy `.claude/rules/memory-*.md` | `docs/agent-context/legacy-memory/2026-12-13-modernization/` | Discovery archive only; do not edit or auto-load |

## Sensitivity

Never copy credentials, `.env.local` values, production data dumps, or private operator records into context files or committed artifacts.
