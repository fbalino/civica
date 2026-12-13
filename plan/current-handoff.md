# Current handoff — Civica

**Updated:** 2026-12-13
**Current objective:** execute Wave 1 modernization (host hygiene, shared memory, CI/test rationalization, Factbook waterfall consolidation, and country map/crash fixes), then hand back for Wave 2 (`/atlas` cartographic rebuild, editorial UI/motion redesign, and 15-country + Home/About painterly watercolor hero pilot).

## Verified production & operations state (2026-12-13)

- Production is live (`civicaatlas.org`) and core nightly jobs (bills, cabinets, caches, page refresh) succeeded in the latest December 12–13 window; Codex daily reliability and incident.io automations remain active.
- `org.civicaatlas.pulse-daily` Mac LaunchAgent was paused (`plist.disabled`) and 4 stale Civica Claude scheduled tasks were archived until Pulse is revisited.
- Open operational items requiring later owner input: US Census API key + legacy selector repair (PR #59), South Sudan November 23 cabinet shrinkage guard decision, and October 15 `snapshot-vintage` fix deployment.

## Wave 1 scope in progress

1. `chore/modernize-foundation-and-ci`: memory migration, ESLint ignore fix + zero baseline, dead code removal, unlocking sepia engraving SHA-256 lock (`validate:hero-assets`), decoupling static paperwork validators from `build:core`, and deduplicating CI `npm test` + wiring `qa-005-route-authorization.spec.ts`.
2. `fix/factbook-waterfall-and-country-maps`: Factbook resolver fixes (`CD-13`, unified `FactRow` hydrator, `jurisdictionIso3` restoration, `XKX -> XKS` alias lookup, build-time `adapter-versions.generated.json` for `snapshot-vintage`), shared typed ETL runner across numeric adapters, data-accuracy fixes (`CD-02`–`CD-05`, `CD-09`–`CD-11`), and CountryMap v6 worker + `oklch` sRGB normalization + DOM isolation (`CD-18`, `CD-19`, `client.route_boundary`).

## Next actions (Wave 2 after Wave 1 review)

- Rebuild `/atlas` cartography, palettes, hover pill, and docked inspector.
- Redesign reader UI and motion on the Uruguay country + Swiss homepage direction.
- Pilot painterly watercolor hero pairs (Home, About, 15 countries) via Codex `$imagegen`.
