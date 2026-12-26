# Civica overhaul plan (2026-12-25)

> **Status (2026-12-26):** waves 1 to 4 are finished on `feat/swiss-redesign`,
> not merged and not published. Wave 5 is open. What waits for the owner is in
> `plan/current-handoff.md`.

Owner request (2026-12-24): major interface improvement with new creative direction, better type and colour, better visualisations wherever a chart exists, better code architecture and CI, and no code or design drift.

Evidence: nine blind audits, each checked by a separate skeptic, plus an independent Gemini Neon review. Raw notes stay outside the repository.

## Direction

Swiss, chosen by the owner on 2026-12-25 from three working prototypes built with real data, with the best parts of Ledger and load-in animation modelled on the owner's Watershed project. Government-class colour stays on the world map and in small dots; country pages have a neutral masthead. The new typeface is part of that choice. Rules: `plan/evidence/EXP-045/direction-swiss.md`.

## Waves

| Wave | Outcome | Branches | Depends on |
| --- | --- | --- | --- |
| 1 | Pages state only what the sources support | `fix/data-honesty` | none |
| 1 | Keyboard, reduced motion, dark first paint, skip link | `fix/shell-accessibility` | none |
| 1 | Pages load only what they show | `perf/page-data` | none |
| 1 | Parallel CI under the required `verify` check | `ci/parallel-pipeline` | none |
| 1 | One token layer, dead CSS removed, a drift gate that sees drift | `refactor/css-foundation` | none |
| 1 | Broken validators, script sprawl, duplicate helpers | `chore/repo-health` | none |
| 2 | One accessible chart kit with every chart form | `feat/chart-kit` | none |
| 3 | Swiss theme, motion, shared components, `/design-system`, DESIGN.md | `feat/visual-system` | css, shell, kit |
| 4 | Home, atlas, country directory | page branches | 3 |
| 4 | Country page: answers first, dense almanac | page branches | 3 |
| 4 | Compare, rankings, governance evidence and change, conditions | page branches | 3 |
| 4 | Elections, parties, leaders, organizations | page branches | 3 |
| 4 | Methodology, constitution, blog, about, API docs, utility pages | page branches | 3 |
| 5 | Fixture database for browser checks, Linux visual baselines, final blind audit | `test/*` | 4 |

Each branch is one pull request, reviewed by an agent that did not write it. One Index change-control record is appended after the last protected file changes.

## Owner decisions

1. Swiss direction: decided 2026-12-25. Publication after the owner sees the real pages.
2. Whether green, behaviour-only pull requests may be merged (a merge deploys).
3. Stored-data corrections, including loading Bjornskov-Rode's own six-way class in place of Civica's reconstruction. Proposed individually with sources; no production write without approval.
4. Fate of the unreachable Index and outcomes research components (about 7,600 lines); kept for now.
