# Civica Academic Publication Readiness — Owner Overview

> **Old checkpoint (checked 2026-12-26).** This page stops in September. The
> checklist now shows 273 of 321 tasks done. Current work is in
> `plan/current-handoff.md`.

## Current checkpoint — September 18, 2026

Repository cleanup and release stabilization are complete. Production now
serves the September release with the selected sharing card. The master
checklist has 273 of 320 tasks complete and 47 remaining; G4 is still blocked.
The map is deferred. PLT-031 is complete: the repaired cabinet and legislative
imports each completed their first ordinary scheduled application with retained
execution and source-freshness evidence. Routine maintenance remains authorized;
the local heartbeat stays quiet unless owner input is needed.
Current evidence is in `plan/evidence/PLT-030/` and `plan/evidence/PLT-031/`.
The remaining-work report is reconciled to the current master checklist.
DAT-037 is complete: the CIA cabinet import no longer stores a page's "Last
Updated" date as every minister's start date, and on 2026-09-29 the
owner-approved repair removed the stored dates, duplicates, and placeholder
rows from production after a full refresh (`plan/evidence/DAT-037/`).
CLM-020 is complete: a number shown beside a publisher's name is that
publisher's own figure or is marked as a Civica calculation, and a permanent
check guards the rule (`plan/evidence/CLM-020/`). DAT-038 is complete: the
election audit's integrity check no longer breaks when an unrelated import
refreshes a shared source, and no election data had changed
(`plan/evidence/DAT-038/`). PLT-032 is complete: the production run record for
the Pulse news import now shows the rows it saved and the sources it
refreshed, even on days one feed fails (`plan/evidence/PLT-032/`). PUL-044
(open, P1) moves GDELT retrieval from Vercel, where GDELT almost never accepts
connections, to the owner-Mac daily runner; it closes after the first
production cycle (`plan/evidence/PUL-044/`). CLM-021 (open, P0) waits for the
owner to choose a
Human Development Report edition and approve a corrected Conditions release.

The phases below describe the overall program, not a list of currently open
tasks. The master checklist owns completion state. The Explore-menu decision
is settled: the grouped dropdown selected August 17 replaces the old megamenu.

## The destination

**Civica Atlas is a provenance-first comparative reference to how every country is governed.**

The atlas is the primary product. Original measurements are secondary research experiments. They can become important, but only after they earn clear constructs, reproducibility, incremental value, uncertainty honesty, misuse resistance, and external review.

The plan does not assume the current Civica Index survives. It also does not assume Civica must abandon original measurement. It creates a fair contest among the current composite, simple established baselines, a source-native evidence dashboard, and more original Civica-native ideas.

## The most promising original ideas

The independent Fable design study identified two especially promising directions:

1. **Measurement Concordance:** show where major governance-measurement projects agree or diverge for a country and construct. This measures the measurement ecosystem, not whether a country is “good.” It must survive source-dependence, midpoint-artifact, stability, and expert-validity tests.
2. **Power and Transfer Ledger:** publish sourced facts about executive tenure, electoral transfers, alternation, and term-limit changes. It is a continuously updated institutional dataset with receipts, not an overall country score. It must survive coding-reliability, historical cross-check, provenance, and freshness tests.

A constitution-to-practice pairing is retained as a slower research track. Pulse becomes a validated governance-event ledger first. The source-native Governance Evidence Dashboard is the floor product even if every original candidate fails.

## What happens in order

### Phase 0 — Truthful beta and control plane

- Correct claims that outrun implementation or data.
- Remove A–F country grades and judgmental bands from the target product.
- Establish the claim tiers, one checklist, evidence rules, CI baseline, and documentation contract.
- Fix release-integrity defects found by the blind audit before they contaminate later analysis.

**Exit:** G1 — public beta language is truthful and every P0 contradiction is owned.

### Phase 1 — Reproducible atlas foundation

- Put every production adapter on canonical `main`.
- Separate observation year, source release, retrieval time, and Civica release.
- Make frozen vintages truly immutable.
- Publish coverage, reconciliation depth, source independence, rights, and known gaps.
- Build the bulk atlas export, codebook, manifests, checksums, clean-room reproduction, and release candidate.
- Deepen source-native trends, elections, constitutional search, and research exports without depending on a Civica score.

**Exit:** G2 — an independently rebuildable atlas release candidate exists.

### Phase 2 — Research tournament and Pulse ledger

Run in parallel:

- **Index lane:** reproduce the incumbent; freeze the full panel; formalize candidates/baselines; preregister thresholds; run longitudinal, out-of-sample, sensitivity, subgroup, novelty, usefulness, and misuse tests; publish a disposition.
- **Pulse lane:** version the ontology/pipeline; preserve evidence; repair clustering and observability; create representative event/no-event samples; prepare double coding; measure retrieval, clustering, attribution, classification, calibration, and subgroup performance; run a prospective shadow period; publish a ledger/numeric-signal disposition.

“No candidate wins” is a successful research outcome. Failed candidates and null results remain archived so they cannot be quietly revived later.

**Exit:** G3 — Index and Pulse each have an evidence-backed disposition.

### Phase 3 — Reader, platform, and verification finish

- Pilot and normalize the engraving color system; regenerate only semantic/art failures.
- Restore the illustration manifest and disclosure.
- Retain the settled grouped Explore dropdown and carry its implementation
  through the remaining visual-review gates.
- Finish design-system, responsive, keyboard, contrast, motion, performance, and visual-regression work.
- Add CI, deterministic lint, API/ingestion contracts, e2e/browser testing, accessibility, performance budgets, job/error monitoring, security, backup/restore, deployment, and rollback evidence.

**Exit:** G4 — all agent-verifiable P0/P1 work is complete. Only explicit human/external checks remain.

### Phase 4 — Human review

- Quietly research qualified reviewers by role; do not contact them early.
- Prepare narrow review packets for atlas/data curation, Index measurement, and Pulse event data.
- Improve the advisory-board route, charter, privacy, and application flow.
- After G4 and owner approval, contact a small ranked set with personalized asks and clear independence/conflict/honorarium terms.
- Preserve reports, publish responses as consented, implement findings, and rerun the release gates.

**Exit:** G5 — independent review is resolved and remaining disagreements are visible.

### Phase 5 — Frozen release and outreach

- Resolve name/trademark/confusion, code/data/art licensing, privacy, terms, accessibility, and noncommercial-source constraints.
- Register the frozen atlas release and DOI.
- Publish reproducible research notes, teaching/notebook assets, sample citations, and a clear methods explainer.
- Run staged outreach to researchers/teachers, research-data librarians, data journalists, governance NGOs, then broader readers.
- Measure citations, downloads, notebook use, teaching adoption, qualified corrections, and reviewer engagement—not only page views.

**Exit:** G6 — the citable release and bounded outreach program are live and monitored.

## What agents can finish before reviewers

Agents can complete nearly all code/data/documentation repair, clean-room reproduction, candidate prototyping, preregistration scaffolding, statistical runs, sensitivity tests, sampling frames, annotation tooling, browser/e2e work, reviewer longlist research, packets, and outreach assets.

Humans are reserved for work that is genuinely human:

- independent construct and codebook judgment;
- blind double coding/adjudication where used as gold evidence;
- constitutional pairing fairness;
- legal advice;
- subjective selection among approved visual concepts;
- final reviewer/contact/name/product decisions.

## The owner's future decisions

No decision is needed to begin the plan. Later gates will bring back only these material choices:

- approve the engraving-grade pilot;
- approve a shortlist/contact terms for independent reviewers;
- decide a keep/rename outcome after evidence and professional advice;
- approve the final disposition of Index/Pulse candidates after the declared tests and external review.

## How progress is reported

`plan/MASTER-CHECKLIST.md` is the single execution checklist. Each task also appears in one numbered area file with an objective `Done when`. A task counts only when:

1. its code/data/content change exists;
2. the named tests and browser checks pass;
3. proof is stored under `plan/evidence/<TASK-ID>/`;
4. both checklist copies are checked;
5. `plan/PROGRESS.md` records the result.

Progress reports show checked/total and percentage overall and by area. Manual or external checks never inflate the automated completion percentage.
