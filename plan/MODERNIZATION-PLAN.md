# Civica Modernization Plan (2026-12)

> **Finished or replaced (checked 2026-12-26). Do not work from this page.**
> Wave 1 is in `main`. Wave 2 was replaced by the Swiss redesign (APR-D181 and
> `plan/2026-12-25-overhaul-plan.md`), which dropped the painted watercolor
> pictures. The current state is in `plan/current-handoff.md`.

Authoritative roadmap for modernizing Civica from the December 2026 baseline.

## Wave 1 — Foundation, Ops Hygiene, CI Rationalization & Core Factbook/Map Fixes

### Track 1: Host Hygiene & Shared Memory
- Pause failing `org.civicaatlas.pulse-daily` LaunchAgent; archive stale one-off Civica Claude scheduled tasks.
- Prune verified merged & clean worktrees; migrate legacy `.claude/rules/memory-*.md` logs to `docs/agent-context/legacy-memory/2026-12-13-modernization/`, trim `AGENTS.md` (<200 lines), and adopt `docs/decisions/` + `plan/current-handoff.md`.

### Track 2: ESLint, Dead Code & CI Rationalization
- Fix `eslint.config.mjs` ignores (`output/**`, `local/**`, `mockups/**`, etc.) and clear `scripts/lint-baseline.json` to 0 errors.
- Remove dead Pulse v1 runtime modules, unused React components (`GovStructureDiagram`, `src/components/widget/`, `FactbookSectionNav`), unused default SVGs, and orphaned scripts.
- Unlock `validate:engraving-color-contract` in favor of `validate:hero-assets` (format, dimensions, size, light/dark pairing, non-documentary disclosure, rights policy).
- Remove paperwork/checklist/lockfile-packet validators and duplicate test runs from `build:core`; wire single-pass `npm test` and `qa-005-route-authorization.spec.ts` into `.github/workflows/ci.yml`.

### Track 3: Factbook Data Waterfall & Country Maps
- Fix `CD-13` (`agreementStatus` separated from `decisionReason`), unify `dbRowToFactRow()`, restore `jurisdictionIso3` in candidate vintage replay & fact panels, centralize `XKX -> XKS` alias mapping, and fix serverless `snapshot-vintage` (`adapter-versions.generated.json`).
- Extract shared typed Factbook ETL runner (`src/lib/factbook/reconcile/etl-runner.ts`) for the 17 numeric sync adapters.
- Fix top live data accuracy bugs (`CD-02` stale CIA cabinet check + per-country guard isolation, `CD-03` caretaker/acting head deduplication, `CD-04` missing leader branch labels, `CD-05` staggered partial legislature detection, `CD-09`/`CD-10` Conditions HDI real source + explicit missing-card state).
- Fix blank country maps (`CD-18`/`CD-19`): serve MapLibre v6 worker + shared module locally, normalize `oklch(...)` tokens to sRGB for MapLibre, isolate MapLibre's DOM container from React fallback UI (fixing the 302 `client.route_boundary` crashes), move attribution below the tile, pin `.toLocaleString("en-US")`, and add `/country/[slug]/error.tsx` diagnostics.

## Wave 2 — Atlas Rebuild, Editorial UI Redesign & Painterly Watercolor Heroes (Pending Review)

### Track 4: `/atlas` Cartographic Rebuild
- Replace coarse 110m Plate Carrée with Natural Earth / Equal Earth + 50m geometry + complete ISO mapping (`AZE`, `BLR`, `GNB`, `VUT`, `TWN`, `XKS`) + microstate markers.
- Replace dark-mode-broken `--tier-*` / un-themed `--peer-income-*` palettes with colorblind-safe OKLCH cartographic palettes and subtle paper borders.
- Replace the 360px cursor-chasing hover card and 520px top-left wall-of-text legend with a lightweight fine-pointer hover pill, docked desktop inspector / mobile bottom sheet, single-row legend bar, and full-viewport layout without scroll trapping.

### Track 5: Editorial UI Redesign, Motion & Watercolor Hero Pilot
- Unify the 60+ pill/chip classes and 25k LOC of CSS onto clean design-system primitives (`Chip`, `Button`, `SegmentedControl`, `DataTable`, `SourceDot`), eliminate inline styles, add `html { scrollbar-gutter: stable; }`, and apply Emil Kowalski craft + `transitions-polish` motion tokens.
- Implement the Uruguay answer-first country profile layout and Swiss homepage clarity.
- Generate painterly, low-saturation watercolor hero pairs (light + dark) via Codex `$imagegen` for Home, About, and 15 pilot countries for owner sign-off before corpus-wide rollout.
