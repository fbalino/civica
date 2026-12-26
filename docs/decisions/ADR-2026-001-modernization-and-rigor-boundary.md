# ADR-2026-001: Modernization & Rigor Boundary

- **Status:** Accepted. Superseded in part on 2026-12-25 by APR-D181 (`plan/DECISIONS.md`): decision 3's design direction and painted watercolor pictures no longer apply.
- **Date:** 2026-12-13
- **Decision owner:** Fernando Balino
- **Scope:** Civica build/CI gates, test suite, Factbook waterfall architecture, `/atlas` cartography, editorial UI/motion, hero artwork, and Pulse Mac scheduling

## Context

By December 2026, Civica's core production site and daily country-data imports remained healthy, while the repository accumulated ~200 validator scripts, 25k lines of fragmented CSS, 60+ pill/chip styles, broken `/atlas` map interaction and colors, blank country maps (`CD-18`/`CD-19`), duplicate ETL adapter scaffolding, and a failing local Mac Pulse runner. Over half of the validator scripts checked static project-management paperwork (checklists, unsent reviewer dossiers, prose strings, and SHA-256 locks on `ci.yml`, `build:core`, `package-lock.json`, and monochrome sepia hero engravings), causing Dependabot PR failures and 4x redundant unit-test runs while 74% of Playwright browser specs were skipped in CI.

## Decision

1. **Separate genuine academic & engineering rigor from compliance theater:**
   - **Keep and enforce in CI / `build:core`:** database migrations, statement-level provenance, numeric quarantine, fact-read selection, candidate vintages, temporal metadata, data value states, research evidence retention, sync freshness, source-input manifests, rights manifests, publisher attribution, jurisdiction status/directory, cron safety, cache consistency, route I/O & privacy policy, API docs, route inventory, content templates, public/numeric/provenance/rights claims, hero asset integrity/disclosures, security scans, ESLint, TypeScript, single-pass `npm test` (including PGlite DB tests), and Playwright browser/a11y/auth/performance suites.
   - **Move out of `build:core` & CI blocking path:** static checklist/progress grepping, unsent reviewer dossier assertions, lockfile-bound governance review packets, SHA-256 self-locks on `ci.yml`/`build:core`, sepia-only engraving color/byte locks (`validate:engraving-color-contract`), Pulse paperwork checks (grouped into `npm run validate:pulse`), and redundant child test invocations. Delete pure tautological charter/rubric unit tests.
2. **Re-center the architecture on the Country Factbook & Data Waterfall:**
   - Consolidate numeric Factbook adapters onto one shared typed ETL runner with centralized ISO-3 alias handling (`XKX -> XKS`), one canonical `FactRow` hydrator preserving `valueStatus`, separated `agreementStatus` vs `decisionReason`, and build-time adapter version hashing so serverless `snapshot-vintage` never reads raw `.ts` files from disk.
3. **Redesign the UI and `/atlas` in Wave 2:**
   - Build the reader UI on the cleaner Uruguay country direction and Swiss homepage clarity, refined with Emil Kowalski UI craft and `transitions-polish` motion tokens.
   - Rebuild `/atlas` into a calm, colorblind-safe Swiss-editorial cartographic surface with a lightweight hover pill + docked selection inspector.
   - Replace monochrome sepia engravings with a painterly, low-saturation watercolor style (pilot: Home, About, and 15 countries via Codex `$imagegen`), keeping light/dark pairs and non-documentary disclosure.
4. **Pause the broken Mac Pulse runner** (`org.civicaatlas.pulse-daily`) and archive obsolete Civica Claude scheduled tasks until the Factbook and Atlas modernization completes.

## Consequences

- Dependabot security updates and UI/asset modernization are unblocked without sacrificing provenance, rights, security, or database/API correctness.
- Every unit test runs once in CI rather than 2x–4x inside nested scripts, while real route-authorization Playwright tests (`qa-005`) become mandatory in CI. As of 2026-12-25 the cases that need no database are mandatory, together with a check that write and chat routes refuse service without their rate limiter; the eight cases that read PostgreSQL first join them once CI has a fixture database.
- Re-enabling Pulse later requires fixing GDELT retrieval, updating retired voter CLI models (`grok-4.7`), and confirming Kimi credentials.
