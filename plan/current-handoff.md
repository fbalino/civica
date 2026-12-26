# Current handoff

**Updated:** 2026-12-26

## Where things stand

- The Swiss redesign (decision APR-D181) is finished on the branch
  `feat/swiss-redesign`. It is not merged and not published.
- `main` and the public site still show the earlier design.
- On country pages, photographs of real parliament buildings replaced the painted
  pictures.
- The owner's review of December 26 is built in: a home page that explains the
  site, source cards that open in place, notes behind an information button, a
  header that returns on scroll up, color by value in dot charts, corrected and
  rewritten texts, new agent instructions, a document search, and fixes from a
  code audit of the imports, jobs, API, and page reads.

## Waiting for the owner

A yes is needed before:

1. Publishing the redesign, after the owner has seen the real pages.
2. Raising the database size for launch day.
3. Correcting wrong records in the database. Each is proposed with its sources,
   and nothing is written to production without approval. This includes loading
   the Bjornskov-Rode six-way government class in place of Civica's
   reconstruction.

A decision is also open on:

- May green pull requests that only change behavior be merged? A merge deploys.
- The implementation amendment to APR-D179 (`plan/DECISIONS.md`), marked as
  awaiting sign-off.
- What to do with the Index and outcomes research components that no page reaches
  (`kept until the owner decides` in `scripts/dead-code-baseline.json`).
- The South Sudan cabinet shrinkage guard. It was open on December 13 and was not
  rechecked on December 26.

## Open work

- Wave 5 of `plan/2026-12-25-overhaul-plan.md`: a fixture database for the browser
  checks, Linux visual baselines and a final blind audit. The specs waiting for
  these are listed in `src/lib/qa/browser-suites.ts`.
- The Pulse runner on the owner's Mac was paused on December 13 (ADR-2026-001).

## Before you work

Until the redesign is merged, start from `feat/swiss-redesign`, not `main`. Check
`git log` to see whether this page still matches.
