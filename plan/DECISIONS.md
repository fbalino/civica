# Civica Academic Publication Readiness — Decisions

This is the durable decision log for the active master plan. New entries append; existing entries are revised only through an explicit superseding decision.

## 2026-07-09

### APR-D001 — Atlas-first product identity

**Decision:** Civica Atlas is primarily a trusted, provenance-first comparative reference to how every country is governed. The atlas, structured data, source trail, and reconciliation are the flagship.
**Why:** This is the project's strongest existing scholarly contribution and the clearest defensible public position.

### APR-D002 — Original scores are secondary experiments

**Decision:** The Civica Index and Pulse are not required to remain headline products. Their UI, API, metadata, and prose must reflect experimental standing until they clear explicit validation gates.
**Why:** Product investment and visual polish cannot substitute for construct validity, reproducibility, calibration, or external review.

### APR-D003 — Index tournament, not predetermined retirement

**Decision:** The current Index competes against simple baselines and materially different candidate designs. The process must permit redesign, demotion, or retirement, but it must also search creatively for a measurement product that exploits Civica's distinctive data.
**Why:** High redundancy is a serious warning but not, by itself, proof that every possible composite or original measurement is valueless.

### APR-D004 — Pulse becomes an event ledger first

**Decision:** Pulse's academically plausible near-term product is a versioned, provenance-rich governance-event ledger. Public numeric governance deltas may return only after prospective, representative, human-anchored validation.
**Why:** Documented-event incidence can be evaluated directly; a latent daily governance score requires evidence the current system does not yet provide.

### APR-D005 — Retire judgmental country grades

**Decision:** A–F grading and labels that classify countries as “failed” are removed from the target product. Future presentation uses source-native indicators, distributions, uncertainty, and neutral descriptive language.
**Why:** Grade cutoffs create unsupported categorical and normative claims and invite misuse.

### APR-D006 — Agent work precedes external review

**Decision:** Codex, bounded Claude/Fable work, automated analysis, blind audits, reproducibility work, and browser QA should complete all feasible internal preparation before reviewers are approached.
**Why:** Reviewer attention should be spent on real scholarly judgment rather than defects agents and tests can resolve first.

### APR-D007 — Human review remains a publication gate

**Decision:** Qualified independent human review cannot be replaced by model panels. It occurs after the agent-complete gate and before authoritative measurement claims or broad academic outreach.
**Why:** External domain expertise, accountability, independence, and reputational judgment are part of scholarly legitimacy.

### APR-D008 — Canonical positioning sentence

**Decision:** The working positioning is: “Civica Atlas is a provenance-first comparative reference to how every country is governed.”
**Why:** It is clear, distinctive, and supportable without leaning on experimental scores.

### APR-D009 — Outreach follows a citable release candidate

**Decision:** Reviewer discovery and outreach preparation belong in the plan, but contact and broad marketing wait for their readiness gates. The first flagship should be a frozen, reproducible atlas dataset/release with DOI, rights manifest, codebook, citation, and case studies.
**Why:** Academic adoption begins with a usable scholarly artifact, not a generic awareness campaign.

### APR-D010 — Name is open to evidence-based change

**Decision:** Civica Atlas may be renamed if trademark/confusion research or professional advice shows material risk or if a stronger distinctive identity emerges. No rename is assumed in advance.
**Why:** The owner prefers avoiding future disputes but does not want an unnecessary brand migration.

### APR-D011 — Subscription-only orchestration

**Decision:** Use Codex and Claude subscription authentication. No paid model API is authorized for this effort.
**Why:** Existing subscriptions can perform the work; cost-bearing fallbacks require separate approval and a hard cap.

### APR-D012 — One active academic-readiness checklist

**Decision:** `plan/MASTER-CHECKLIST.md` becomes the single execution source of truth for this effort once validated. Existing dated plans are preserved as historical inputs; still-relevant open work is imported, and superseded work is documented.
**Why:** Civica currently has many overlapping plans, which makes progress and authority difficult to establish.

### APR-D013 — Behavior and public methodology change together

**Decision:** Any change to scoring, classification, sources, cadence, uncertainty, missingness, routes, or release status must update all public and operational documentation in the same task.
**Why:** A research reference cannot tolerate code, data, and published methodology describing different systems.

### APR-D014 — Credit-aware worker routing

**Decision:** Primary Codex performs routine implementation and verification locally. Do not spawn Sol-class Codex subagents for ordinary work. Use Luna/Terra only for bounded, low-context lanes when the available tool can actually guarantee that model choice; otherwise do the work in the primary session. Fable 5 remains the key decision-maker for consequential visual/product design choices. Claude Sonnet or Opus may handle bounded routine critique or research. No paid API fallback is authorized.
**Why:** The planning audit consumed roughly 60% of the owner's available OpenAI session credits; uncontrolled high-reasoning fan-out is unsustainable and unnecessary for sequential implementation.

### APR-D015 — One epistemic tier per public claim

**Decision:** Every registered headline claim receives exactly one of seven canonical tiers: institutional posture, source-reported fact, reconciled fact, derived descriptive metric, research-beta estimate, experimental heuristic, or retired/deprecated output. The full allowed-language and disclosure contract lives in `plan/decisions/claim-tier-v1.md` and the machine-readable definitions live in `src/lib/claims/claim-tiers.ts`.
**Why:** Readers and future agents need a stable way to distinguish upstream facts, Civica transformations, estimates, prototypes, retired outputs, and project-status promises. One tier per atomic claim prevents mixed sentences from borrowing stronger standing than their evidence allows.

### APR-D016 — Monte Carlo bounds are input-variation ranges

**Decision:** The current Civica Index Monte Carlo output is described as a central input-variation range under declared perturbation assumptions, not a confidence interval or estimated location of a latent true country score.
**Why:** The implementation varies normalized inputs with fixed heuristics; it does not specify or estimate a sampling model that supports confidence-interval interpretation.

### APR-D017 — Pulse schedule, completion, and measurement are distinct claims

**Decision:** Public Pulse copy may state that the v2 pipeline is scheduled daily, but it must separately expose the most recent completed computation and must not describe the output as a live, real-time, or continuous governance measure.
**Why:** Cron configuration proves intended cadence, not successful execution or observability of governance change. The public event ledger is the evidence-bearing artifact.

### APR-D018 — Removing grades does not retire the Index

**Decision:** The current 0–100 Civica Index, its dimensions, histories, rankings, pipeline, and APIs remain an active research-beta system while they enter the benchmark and validation tournament. Removing A–F and qualitative score bands removes an unsupported presentation layer; it is not a decision to retire the composite.
**Why:** The Index may be hardenable or may inspire a more valuable construction. That question must be answered by construct, redundancy, sensitivity, temporal, predictive, and out-of-sample evidence rather than by the fate of its old grade labels.

### APR-D019 — Bounded delegation is encouraged

**Decision:** Superseding APR-D014's temporary scarcity constraint, the primary Codex agent should use bounded subagents and subscription-authenticated Claude workers when parallelism materially improves speed or audit quality. Keep task boundaries narrow, avoid redundant high-reasoning fan-out, and retain Fable 5 as the key decision-maker for consequential design choices. No paid API fallback is authorized.
**Why:** The owner's OpenAI and Anthropic/Fable allowances have reset, and two Anthropic accounts are available. Cost discipline still matters, but useful delegation should not be artificially suppressed.

### APR-D020 — Prelaunch public documentation states current truth

**Decision:** Because Civica has no current user or API migration burden, public pages and methodology describe only the best current system in the present tense. Implementation history, superseded designs, field deprecations, and dates remain in internal plans, schema/audit notes, and version control unless a reader needs them to interpret a released dataset.
**Why:** Public migration pages and “we used to do A, then changed to B” prose add complexity without serving a real compatibility or scholarly need. A clean prelaunch reference should explain what Civica is, not narrate its private build history.

### APR-D021 — Mutable public counts are generated or frozen

**Decision:** A public claim about Civica's current coverage, row count, source count, or dataset scope resolves from registered runtime state and has a nonnumeric outage fallback. A historical value is allowed only when the same visible passage identifies its frozen release or date. Limits, targets, and sample payloads must identify themselves as such. The explicit registry and validator live in `src/lib/claims/public-numeric-claims.ts`.
**Why:** Undated literals silently become false as the database changes. Runtime values keep current surfaces aligned; visibly frozen facts remain reproducible; explicit illustrative labels prevent example payloads from masquerading as measured coverage.

## 2026-07-10

### APR-D022 — Pulse ledger primary; dimensional effects remain public experiments

**Decision:** Pulse's evidence-bearing product is the event ledger. Civica may keep the five named per-dimension effects visible during validation only as explicitly versioned public experimental heuristics with no merged Pulse score, rank, grade, or claim of established measurement. This clarifies and supersedes APR-D004's implication that every numeric effect must disappear until validation: promotion to a research measurement still requires the representative, human-anchored gates in Area 05. The current runtime method is `pulse-v2.1-beta`, the taxonomy remains `v2.0`, older rows remain explicitly mixed and unversioned rather than receiving a fictitious migration version, and the April 2026 ten-case result remains an archived diagnostic for an earlier architecture.
**Why:** Readers can inspect provisional behavior without confusing it with a validated governance measure, while the provenance-rich ledger remains primary and “no public numeric signal” stays an allowed outcome of the later tournament.

### APR-D023 — The current Index is a transparent Beta aggregation, not a validated verdict

**Decision:** Keep the Civica Index active as a secondary research-Beta convenience aggregation of four externally attested governance indicators. The canonical live method is the Beta/v2 path: fixed-bound normalization of V-Dem Democratic Quality, World Bank WGI Rule of Law, Freedom House rights, and Transparency CPI; mandatory Democratic Quality and Rule of Law; re-proportioned available weights for partial estimates; and a rounded Monte Carlo median with a central input-variation range. Public presentation remains neutral and grade-free. Legacy v1 code and rows stay archived for reproducibility, not as the public default.
**Why:** The construction can be transparent and useful without claiming independent validation or a categorical country judgment. The later G3 tournament—not documentation drift—will decide whether the current aggregation, a redesigned Index, or no composite provides incremental value.

### APR-D024 — Every methodology/release concept has one canonical documentation source

**Decision:** A methodology or release concept is authored from exactly one named path/symbol. Other public or operational surfaces must consume it through generation, interpolation/import, a contract test, or a link-only reference declared in `src/lib/docs/doc-concepts.ts`. Generated reader blocks use invisible Markdown reference markers; code-owned rich tables use generated data rather than copied numeric arrays. New formula copies, stale registered routes, broken anchors, and generator drift fail `npm run validate:doc-sources`.
**Why:** Civica cannot become citable while formulas, route examples, and release claims can silently diverge across markdown, TSX, API examples, runbooks, memory, and README material. One canonical source plus executable mirrors keeps current truth legible without publishing private migration history.

### APR-D025 — The replication route is a fail-closed status ledger until its artifacts exist

**Decision:** Before publication, `/civica-index/replication` identifies itself as `Not published`, renders every required component from one typed status inventory, and exposes no artifact link. G2 owns the broader atlas release package; G3/IDX-028 decides whether the current Index is reproduced, redesigned, or retired; GOV-021 and QA-020 own archival/clean-room gates. The route may switch to `published` only when every required component is `available` with a valid path.
**Why:** A future-facing contents list can imply that a package is obtainable even when a warning says otherwise. A component ledger makes absence legible now and provides a mechanical, testable path to real links later without pre-committing the Index tournament outcome.

### APR-D026 — Operational documentation is executable current truth

**Decision:** `README.template.md` remains the authored README source; generated `README.md` carries independent template and rendered-body hashes. `npm run validate:doc-references` is the build gate for documented npm commands, direct routes, repo file pointers, schema-table count, CRON-secret scope, generated README freshness, the four required project-memory files, and sealed current-runtime memory claims. Reader methodology states the rules that apply now; pre-launch hot-fix and migration narratives remain in version control rather than public prose.
**Why:** Operational prose is part of the research artifact. A route, command, schema count, cron contract, or methodology rule that cannot be mechanically checked will drift again and undermine both reproducibility and reviewer trust.

### APR-D027 — Public API contracts are generated from strict runtime schemas

**Decision:** `src/lib/api/contract/` is the canonical contract layer for public API response schemas, route metadata, generated examples, and bulk-export CSV shape. Route shaping functions must call strict Zod `parse()` at runtime. `/api-docs` renders from the endpoint registry, and `npm run validate:api-docs` must close the set of live versioned GET routes, documented entries, schema-valid examples, parameters, error statuses, CORS/rate-limit claims, and deprecation behavior. Deprecated structural-family fields use only the constants and response helpers in `src/lib/api/deprecation.ts`; conditional taxonomy deprecation applies only when the legacy branch is requested.
**Why:** Hand-copied API prose and illustrative JSON can silently diverge from real responses. A single executable contract makes extra or missing fields fail locally, keeps documentation and fixtures synchronized, and preserves consistent machine-readable retirement signals without mislabeling unaffected responses.

### APR-D028 — Public metadata is an all-route executable contract

**Decision:** `src/lib/site.ts` owns the hardcoded production apex and the checked-in metadata content release date; metadata must never derive its public host from a preview environment. `src/lib/seo/metadata-contract.ts` defines canonical, Open Graph, Twitter, research-posture, JSON-LD, and Dataset validity. `npm run validate:metadata` is the DB-free build guard, while `npm run crawl:metadata` must fetch every generated sitemap location and enforce exactly one route-real apex canonical and `og:url`. Sitemap `lastModified` values come only from stored jurisdiction timestamps, blog publication dates, comparison-member maxima, or the checked-in release date—never the request clock. Index metadata states research-Beta posture and Pulse metadata states experimental or archived-diagnostic posture.
**Why:** Search and scholarly discovery surfaces are part of the publication artifact. Correct page prose is insufficient if crawlers receive duplicate/off-domain canonicals, fabricated modification dates, unqualified research claims, or malformed Dataset metadata. An all-route crawl makes those failures observable before release.

### APR-D029 — Editorial engravings are disclosed illustrations, not evidence

**Decision:** Country and territory engravings are AI-assisted, non-documentary editorial illustrations with no evidentiary role. `/licensing#imagery` is the canonical policy; About stays link-only; every engraving masthead renders a restrained structural disclosure link whether or not a landmark caption exists. The policy must state the incomplete launch-corpus generation-record and QA posture, a contact-based correction path, and that no separate third-party reuse license is granted pending provenance/legal review. A filename cannot prove manifest completeness: the build guard remains fail-closed until per-asset coverage is validated. Captions occupy their own final masthead row so map/image tiles cannot obscure them.
**Why:** Attractive generated art should never be mistaken for documentary source material, and absent prompts/references/rights cannot be papered over with a fictional manifest. Point-of-display disclosure plus one honest policy gives readers useful context without turning every country hero into a warning banner.

### APR-D030 — Research terms are executable publication contracts

**Decision:** `src/lib/research-terminology.ts` is the canonical source for Civica's definitions of source, observation, fact, reconciliation, estimate, indicator, index, signal, event, confidence, uncertainty, validation, replication, and peer review. `/glossary` imports those definitions rather than copying them. Registered research surfaces must link to the glossary or pass the narrow, sentence-aware terminology lint. Civica may not affirm that its own outputs are validated, peer reviewed, calibrated confidence intervals, or independently replicated until the corresponding evidence gate is actually satisfied; negated status, external scholarship, implementation discussion, and explicitly qualified language remain allowed.
**Why:** Academic vocabulary carries methodological commitments. A shared public definition plus targeted fail-closed fixtures prevents casual wording from upgrading a Beta estimate or internal check into a stronger scholarly claim, while avoiding a blunt ban on ordinary research discussion.

### APR-D031 — Publication policy separates current capability from frozen-release rules

**Decision:** `content/policies.md` is the single canonical correction, retraction, supersession, versioning, known-limitations, API/data-correction, preservation, and notification policy. Six research artifacts form a closed registry and carry link-only mirrors. The current site is explicitly a mutable, pre-G2, single-maintainer service: public correction intake/logging exists, but automated release-note publication, universal historical addressability, a versioned historical API, frozen release archives, and email/subscriber notification do not. Best-effort targets come only from `disputeSla`. A pure, clock/DB/network-free simulator defines and tests the changelog, supersession-marker, and release-note records that a future frozen release must produce.
**Why:** A serious correction policy must be both operationally honest today and precise enough to govern later releases. Treating policy requirements or a test simulator as already-shipped archive infrastructure would recreate the exact documentation overclaim the academic-readiness program is meant to remove.

### APR-D032 — Claims and documentation ship through one fail-closed gate

**Decision:** `npm run validate:claims-docs` is the canonical DB-free claims/documentation gate for local builds and GitHub push/pull-request checks. Its typed manifest must cover registry completeness, mutable numeric templates, routes/anchors, API examples, methodology fixtures, experimental labels, and prohibited terminology/policy language. Existing specialist validators remain the semantic authorities; per-category seeded orchestration fixtures prove that a failed or missing child result cannot be swallowed. The production build calls the aggregate gate once, while non-claims guards remain explicit outside it.
**Why:** A collection of independently useful validators is not a release contract if contributors can omit one, CI runs a different subset, or the wrapper reports success after a child failure. One manifest, one documented command, and two layers of negative fixtures make drift visible without duplicating each validator's logic.

### APR-D033 — Free access and reuse permission are separate contracts

**Decision:** `/licensing#reuse`, generated from `src/lib/claims/reuse-rights.ts`, is Civica's canonical interim current-rights registry. Free/no-account access, download, citation, and permission to display a hosted embed do not grant blanket permission to redistribute, republish, or derive from the underlying data. Upstream rights remain source-specific; Dataset JSON-LD pairs `isAccessibleForFree: true` with the explicit access-vs-reuse boundary and canonical rights URL. The public repository is source-visible but has no root license file and must not be called open-source or MIT-licensed. This interim artifact must identify itself as incomplete: DAT-003 owns the future source/field/product/release manifest, while BRD-007/008 own the code-license choice.
**Why:** Civica combines public-domain, CC0, non-commercial, publisher-restricted, derived, hosted, and not-yet-released artifacts. Treating reachability as permission would misstate those rights; pretending the interim table is the complete DAT-003 manifest would create a different false assurance. A typed, visibly incomplete registry gives readers an honest rule now while leaving the release-level legal and technical work explicit.

### APR-D034 — Provenance coverage is measured by compact renderer class until DAT-005

**Decision:** CLM-019 measures ten distinct compact empirical renderer classes across home, Atlas, rankings, and embeds. A class counts as complete only when source, date/vintage, and rights linkage are accessible on that compact surface; a downstream page link alone does not count. The generated current result is 4/10 (40%): rankings metric cells and the three fixed embed presets pass, while the homepage jurisdiction count, homepage country cards, homepage Index teaser, Atlas choropleth layers, Atlas hover card, and custom selected-fact embeds are named exceptions. Machine-readable source attribution derived from the canonical Index normalization table and machine-readable rights metadata satisfy the fixed-embed contract; vintage remains visible. This percentage describes renderer classes, not database facts or statement rows; DAT-005 owns dataset-wide fact-key coverage.
**Why:** Counting database rows would answer a different question from CLM-019's surface-level promise, while treating a generic downstream link as point-of-use provenance would inflate the result. A small, closed renderer registry makes the public limitation reproducible now and prevents a UI coverage statistic from masquerading as scholarly statement-level provenance.

### APR-D035 — Reproduce the current Index faithfully before judging its design

**Decision:** The frozen `2024-Q4` Beta release is reconstructed from four publisher artifacts through canonical pure parsers and a checked-in coverage manifest. Democratic Quality contains 170 V-Dem rows plus a separately attributed 20-row World Bank WGI Voice & Accountability fallback where no V-Dem release row exists. The fallback is a disclosed construct substitution, not an equivalent V-Dem measure and not a new source disguised as V-Dem. Its presence is preserved for exact release reproduction; the later preregistered Index tournament decides whether it remains, is redesigned, or loses to another candidate. HDI and GPI remain Conditions inputs rather than being described as dimensions of the current four-dimension Index.
**Why:** DAT-001 must make the deployed artifact reproducible without silently redesigning it. Hiding the fallback would make the methodology false, while deleting it during adapter recovery would change coverage before comparative validation. Exact input hashes, release exclusions, row counts, and semantic checksums separate faithful reconstruction from the later question of scholarly value.

### APR-D036 — Source specifications and captured release inputs are different records

**Decision:** `source-input-manifest/v1` separates a closed specification for every deployed pipeline/source from a captured input admitted to a named release. A captured input must carry its exact access URL, retrieval timestamp, SHA-256 of the retrieved bytes, upstream version and vintage, format, expected coverage, redistribution posture, and a SHA-256 adapter version derived from the implementation files. `last_sync_at`, output-table hashes, estimates, and reconstructed timestamps cannot substitute for missing input captures. The frozen Index has four valid captures. The pre-G2 Atlas is not a frozen release and remains unpublishable while its required captures are absent; generation must fail rather than emit a partial manifest.
**Why:** Stable source metadata explains how an adapter is meant to work, but it cannot prove which bytes produced a release. Conversely, requiring historical inputs that were never retained would tempt fabricated provenance. Keeping the two layers explicit gives current released artifacts exact evidence and makes the remaining Atlas capture debt mechanically visible for DAT-011, DAT-019, and G2.

### APR-D037 — Unverified reuse rights fail closed at the export boundary

**Decision:** `src/lib/rights/manifest.ts` and `/api/rights-manifest` are the canonical source, field-class, product, and release-artifact rights contract. A source may permit public export only after its terms have been verified; guessed or inherited posture labels never become permission. Restricted, non-commercial, and pending records remain visible but blocked. The frozen Index input manifest distributes metadata and hashes only, with publisher payloads explicitly excluded. The legacy mixed-source country JSON/CSV route is withheld with HTTP 503 because it cannot prove allowed terms for every emitted field; DAT-017 and DAT-027 own the rights-filtered replacement.
**Why:** A manifest that lists licenses but still emits ambiguous or unverified fields would document the risk without controlling it. Keeping uncertain terms explicit and mechanically blocking incompatible output makes rights provenance part of the release contract instead of a reader warning.

### APR-D038 — Jurisdiction inclusion never implies sovereignty

**Decision:** `jurisdiction-status/v1` is the canonical entity-status taxonomy. Its five classes are `sovereign_state`, `associated_state`, `dependency_or_territory`, `disputed_or_limited_recognition`, and `aggregate_or_special_area`. Only the first class enters sovereign-state totals. The sovereign inventory is closed to the 193 current UN members plus a separate sourced Holy See rule; Cook Islands and Niue remain associated states; statistical codes, Atlas inclusion, profile availability, and an unknown ISO code never confer sovereign status. Every row stores source IDs, review date, a neutral note, administering relationship where applicable, and a dispute flag. Unknown rows abort ingestion and migration rather than inheriting the old default. ATL-006 owns the Fable-led presentation of these already-adopted data rules across every surface.
**Why:** Civica's 253 reference entries mix states, territories, associated states, contested entities, geographic areas, and one grouped island record. Treating a page inventory or ISO-like identifier as a political-status judgment produced incorrect counts and erased important distinctions. A closed classification with conservative public wording makes the scope measurable without pretending Civica can adjudicate sovereignty disputes.

### APR-D039 — Fact provenance and UI provenance are separate denominators

**Decision:** `fact-provenance-coverage/v1` measures active database evidence as jurisdiction/fact-key groups and measures statement-ledger rows separately. A fact is source-linked only when every active observation in its group resolves to a source registry row, license, and row- or source-level URL. Single-source means one distinct source ID. The provisional two-plus-independent count uses a conservative native-publisher screen: CIA Factbook, Wikidata, and UN Data are compilations/aggregators; when a native publisher is present they do not add an independent family, and secondary-only evidence counts as one family. A live row is operationally stale after 180 days since retrieval; registered frozen archives are excluded. The checked report and `/api/provenance-coverage` publish full country and fact-key breakdowns. The earlier compact-renderer 4/10 audit remains a distinct presentation metric. DAT-006 must replace the provisional family screen with claim-level origin and republication mapping before Civica treats source independence as final.
**Why:** Database lineage and point-of-use disclosure answer different questions, and counting raw rows or source IDs would inflate both. A closed fact-group denominator makes coverage reproducible now, while the conservative family rule avoids calling two repackagings independent evidence before the deeper audit exists.

### APR-D040 — Source independence is a claim-lineage property

**Decision:** `reconciliation-coverage/v1` assigns every canonical fact key exactly one operating policy: `single_source_passthrough`, `multi_source_resolver`, `manual_review`, or `unsupported`. Independence is counted only across measured observations whose claim-level lineage resolves to distinct producing families. A republisher shares the upstream family's ID; a projection does not corroborate a measurement; CIA Factbook and Wikidata compilations do not establish independent origin; unknown mappings collapse into one ineligible family until reviewed. The checked audit is published at `/api/reconciliation-audit`, and the fact coverage report imports the same lineage function rather than maintaining a second approximation.
**Why:** Two database rows can be copies of one estimate. Counting publisher labels without tracing the producer overstated independent support, especially for World Bank/UN demographic data, World Bank/ILO labour data, UNDP/UNESCO education data, and Eurostat/NSO handoffs. One executable lineage registry makes the conservative rule inspectable, testable, and shared by the audit and public coverage metric.

### APR-D041 — Canonical selection is deterministic and self-explaining

**Decision:** `source-precedence/v1` is the adopted resolver contract. Active measured rows outrank projections; projections win only as a disclosed fallback. Group A/C retain the CIA incumbent subject to review, while Group B uses effective data vintage, material-error and reference guards, and the fact-key-specific growth-comparability exception. Equal-vintage ties prefer the country's NSO, then producing institutions or the registered UN direct-access path, downstream republishers, compilations, referenced Wikidata, and the frozen CIA archive; a final source-ID comparison removes row-order dependence. Every selection emits six ordered trace categories and public API provenance returns the trace.
**Why:** A label such as `fresher_winner` cannot show which rows were eligible, whether a projection was excluded, whether the selected publisher republished another family, which guard fired, or which vintage actually decided the value. The prior same-tier tie also allowed query order to choose between identical UN and World Bank population rows. A versioned rule and trace make the selection reproducible and reviewable.

### APR-D042 — Source freshness is evidence of a successful committed write

**Decision:** The `markSourcesSynced*` API family in `src/lib/db/source-freshness.ts` is the only sanctioned path for changing `sources.last_sync_at`. `markSourcesSynced()` stamps after a non-dry committed write reports a positive safe-integer row count, normalized source IDs, and a valid timestamp. `markSourcesSyncedTransactionQuery()` and `markSourcesSyncedFromInsertedRowsCte()` are the atomic forms: they commit freshness in the same database transaction or statement as the domain rows and derive eligibility from actual inserted rows, so later failure, empty input, and duplicate-only work stamp nothing. No caller may emit its own freshness update. The repository validator scans every production source file and self-tests direct-set, upsert, and raw-SQL detection plus safe controls.
**Why:** Freshness is a claim about data actually written, not that a job started, reached an upstream endpoint, or attempted an update. One fail-closed helper and a self-testing whole-source scanner prevent empty, partial, dry, or failed runs from making stale inputs appear current.

### APR-D043 — The schema dictionary is generated, reviewed policy plus exact structure

**Decision:** `schema-data-dictionary/v1` covers the full 49-table Drizzle schema, including internal and private tables so release boundaries remain explicit. Drizzle supplies names, exact SQL types, nullability, defaults, primary/unique/index groups, and foreign keys. A reviewed table-policy registry supplies row grain, release scope, source or derivation, cadence, vintage semantics, rights, and deprecation. The generator materializes those dimensions on every one of the 558 columns. The checked artifact carries a structural SHA-256 fingerprint, and the production build compares the whole generated result byte-for-byte with the checked JSON.
**Why:** Hand-maintaining hundreds of structural entries would drift, while deriving research meaning from column names would produce a technically complete but unreliable codebook. Separating exact schema introspection from reviewed semantic policy gives reviewers a usable field map and makes every schema or policy change visible in code review. Current SQL nulls still collapse several absence states; the dictionary says so, and DAT-015 owns the storage/API repair.

### APR-D044 — Derived rows carry a complete version envelope

**Decision:** `derivation-version-envelope/v1` records methodology, algorithm, prompt, taxonomy, source basket, and normalized source IDs on every named DAT-010 research output. Each axis is explicitly `versioned`, `not_applicable`, or `legacy_unversioned`; blank or implicit states fail. A content-derived `derivation_version_key` supports indexed filtering and stable rebuild selection. Index dimension/composite writers, Pulse v2 classification/delta writers, reconciliation snapshots, government-taxonomy writers, and release contracts all use the same typed envelope. Existing production rows were migrated transactionally with honest legacy markers rather than reconstructed guesses.
**Why:** A broad label such as `beta` cannot identify which transform, prompt, category system, or input set produced a value. Guessing those details for historical rows would create false provenance. A shared envelope makes applicable versions comparable across products, preserves explicit non-applicability for deterministic work, and lets later immutable-release tasks distinguish legacy records from fully reproducible rows.

### APR-D045 — Restricted release inputs are retained as fail-closed reconstruction records

**Decision:** `raw-input-retention/v1` is the current release-to-input archive contract. For the named `ci-beta-2024-Q4` release it records the exact publisher-byte SHA-256, retrieval time, access URL, upstream version/vintage, adapter hash, redistribution posture, rights record, and reacquisition instructions for each of four captures. Publisher payloads are excluded. Five released dimension groups map to those captures with row counts and semantic SHA-256 checksums; the composite declares its dependency on all five. Reacquired bytes that differ from the recorded hash are a different input and must stop reconstruction. Atlas G2 and Pulse v2 are not frozen releases and receive no retrospective capture records.
**Why:** Mutable download URLs cannot identify historical bytes, and storing restricted publisher files in a public repository would violate the rights posture. Exact hashes plus dated acquisition and semantic-output records preserve a verifiable reconstruction path without redistributing source payloads or pretending that currently available upstream bytes are the release input.

### APR-D046 — Migration history is declared, planned, and never inferred from `db:push`

**Decision:** `src/lib/db/migration-registry.ts` closes every checked SQL migration and operational production-data change with its real journal status, forward artifact, restore-or-forward-compensation posture, read-only live row-count plan, invariant command, and release-note linkage. The incomplete legacy journal remains explicitly incomplete until DAT-026 replaces it with an authoritative baseline and ordered history. `npm run db:push` refuses; only an explicit local-only wrapper may push to a disposable non-production database.
**Why:** An unordered set of files, sequence collisions, one-off repair scripts, and schema diff pushes cannot establish what changed in production or how to assess and recover it. Recording the historical gaps is more reliable than rewriting them, while a live zero-write plan and fail-closed registry make every future change reviewable now.

### APR-D047 — Release quality can be implemented before the data is clean

**Decision:** `npm run validate:release-quality` is the strict live gate across nine closed invariant families and exits nonzero on any current blocker. Its checked JSON report may therefore carry `status: fail`; the DB-free build guard verifies that the report, policy, category counts, and remediation fields are internally honest without converting a failed audit into a pass. Equivalent unit labels are normalized semantically, and explicit fact-key plausibility bounds outrank generic percentage fallbacks. Existing repairs remain with their named tasks: DAT-028 owns statement-subject orphans and DAT-029 owns active numeric-envelope corruption.
**Why:** A quality system that can only be merged after all historical defects are repaired hides the very evidence needed to plan those repairs. Allowing the checked report to fail, while making the release command strict and the report-integrity command tamper-evident, gives the build a truthful baseline and prevents publication until the named anomalies are cleared.

### APR-D048 — Data absence is typed state, not a substitute value

**Decision:** `data-value-state/v1` is the closed availability contract for country facts, indicator history, and country metrics. `observed` and `disputed` require a real value; `missing`, `unknown`, `not_applicable`, `not_observed`, and `withheld` forbid a value and require an explanatory reason. Observed rows have no reason. Database constraints enforce the same shapes, APIs publish an explicit status envelope, shared UI renders each state distinctly, and future export schemas retain status and reason. Rights-based withholding takes precedence over other public states, while an unresolved factual dispute takes precedence over an otherwise observed status. Zero remains an observed number, and empty strings never encode absence.
**Why:** A null, zero, blank, dash, or omitted field cannot tell a researcher whether Civica searched and found nothing, cannot interpret the concept, considers it inapplicable, has not observed it yet, disputes it, or cannot publish it. One contract across persistence and presentation preserves the distinction for analysis, citation, review, and later releases.

### APR-D049 — Research evidence mutations retain their prior state

**Decision:** `research-evidence-retention/v1` uses synchronous database triggers to capture every update and deletion across a closed registry of 29 evidence-bearing relations. Each history row contains the full prior state, resulting state for updates, relation and row identity, operation, reason, actor, and database time. The history table rejects updates and deletions. Pulse raw inputs retain terminal event, non-governance, or invalid dispositions with the classifier decision and reason; only pending rows return to classification. Pulse source and review-audit foreign keys are restrictive. Internal Pulse and reconciliation views provide stable error-study queries. Rate-limit counters are the sole registered deletion exemption because they contain no research or source evidence.
**Why:** Current-state tables cannot support false-positive, false-negative, or historical replay studies after an upsert or cleanup erases the prior row. Application-only audit calls also leave gaps when a writer forgets them or an audit insert fails after the mutation. Database triggers close those paths centrally. The contract starts at migration `0024`; it does not claim to recover evidence deleted earlier.

### APR-D050 — The first Atlas export is a frozen canonical-snapshot package

**Decision:** `civica-atlas-export/v3` publishes one gzip-compressed JSON package for release `atlas-2026-07-11`. It contains stable jurisdiction identity/status rows and the rights-cleared canonical selections stored in the immutable Q1 vintage, limited to CIA Factbook, Wikidata, and World Bank. Every fact carries the label, cutoff, selected source-row ID, content hash, method, observation/reference year, upstream dataset release, retrieval time when retained, Civica publication version, and embedded source-rights record. Index, Pulse, alternates, restricted sources, images, constitution text, and raw publisher payloads are excluded. The legacy per-country mixed-source route stays blocked for DAT-027.
**Why:** Reading active `country_facts` allowed a regenerated historical release to absorb post-cut changes. Reading the immutable snapshot makes the package a real as-published citation surface. A narrow canonical release is useful now while DAT-027 retains ownership of the richer canonical-plus-alternates design.

### APR-D051 — Release identity includes semantic and file-level checksums

**Decision:** `civica-release-bom/v1` is the release bill-of-materials contract. The normalized Atlas JSON has a semantic SHA-256 and uncompressed size; its gzip artifact has an independent file SHA-256 and byte size. The BOM records row counts, governing schema versions, the source commit used to generate the export, tool versions, and one entry per included source with row count, upstream vintage labels, observation-year bounds, retrieval cut, and semantic row hash. The public manifest route serves the checked BOM with immutable caching. Live validation rebuilds the export and BOM from the database and requires exact equality while holding the recorded source commit and tool set fixed.
**Why:** A single archive checksum can prove file integrity but cannot explain which code, schemas, inputs, or tools produced it, nor distinguish harmless compression differences from changed normalized data. Recording both levels and the input inventory makes release comparison and later clean-room reproduction objective.

### APR-D052 — Clean-room evidence is narrow, public, and exact

**Decision:** `civica-clean-room-fixture/v2` is a legally shareable miniature release input containing three jurisdictions and one permitted frozen canonical row each from CIA Factbook, Wikidata, and World Bank. It runs through the production Atlas export builder, which fails on blocked source rights, missing jurisdiction joins, and invalid vintage/hash/method metadata. The checked contract requires exact fixture and canonical-export SHA-256 values, exact row counts, no runtime network request, and no database or model credential. This fixture does not claim to reproduce upstream publisher bytes that Civica never captured.
**Why:** A small public fixture can objectively prove that the released transformation, rights, join, validation, and build paths are portable without redistributing restricted publisher files or inventing historical inputs. Keeping that proof separate from full release reconstruction preserves an honest boundary until the source-input capture debt is closed.

### APR-D053 — Domain coverage is measured against one explicit denominator

**Decision:** `atlas-domain-coverage/v1` is the operational coverage contract for elections, constitutions, offices, people, parties, organizations, bills, indicators, and images. Jurisdiction coverage always uses the closed `jurisdiction-status/v1` `sovereign_state` class; every domain separately declares its record grain, completeness fields, source families, source and domain run timestamps, known gaps, and thresholds. Coverage or measured-field completeness below 80%, a successful run older than 180 days, or an unavailable run timestamp creates a visible warning. Per-source freshness is evaluated independently so a recent source cannot conceal a stale companion. A warning documents debt and does not block the checked report or imply release completeness.
**Why:** A single undifferentiated “country coverage” number hides that elections, party snapshots, bills, portraits, and indicator observations have different grains and optional fields. One generated contract makes those differences inspectable while preserving a shared denominator and a deterministic alert policy. Keeping the organization timestamp warning open is more accurate than inferring a successful run from row modification time.

### APR-D054 — Recovery proof separates database portability from provider controls

**Decision:** `backup-restore-drill/v1` requires a production-read-only logical snapshot through Neon's direct endpoint, a new loopback-only PostgreSQL 17 restore target, exact schema/count/critical-table hash comparison, a local physical base backup plus named WAL restore point, and independent restoration of the frozen Atlas archive against its BOM. Recovery time starts when a valid dump is available and ends after the restored database passes its count query. Database dumps, WAL, clusters, and credentials remain temporary and uncommitted. Provider-managed Neon retention and disposable-branch PITR remain a named external check until management credentials, cost, retention, and deletion policy are approved.
**Why:** A logical restore proves Civica's database can leave the managed service, while WAL replay proves the PostgreSQL recovery mechanics and verification procedure without mutating Neon. Neither result establishes the provider plan's retention promise or branch controls. Keeping that distinction explicit avoids calling a local engine test a hosted-service guarantee while still producing a real, safe recovery drill now.

### APR-D055 — G2 reproduces the released canonical snapshot, not lost upstream bytes

**Decision:** `atlas-2026-07-11-g2-rc1` treats the normalized, rights-cleared rows from the named immutable Civica vintage as the reproduction input for the Atlas release candidate. The bundle records per-source semantic hashes, vintages, retrieval cuts, rights, and exact export-builder source, then reconstructs the canonical snapshot export and verifies both semantic and compressed hashes offline. It states that unretained upstream publisher bytes cannot be replayed. The G2 checklist does not certify end-to-end historical publisher ingestion, alternate-observation coverage, Index/Pulse replication, DOI registration, or source accuracy.
**Why:** Retrospectively inventing raw input hashes or acquisition times would corrupt provenance. The immutable Civica snapshot provides a useful reproducible artifact while the missing upstream-capture and alternate-observation boundaries remain visible to reviewers.

### APR-D056 — A citation handle is append-only and corrections form explicit lineage

**Decision:** Every named Atlas or Civica Index vintage is immutable after insertion. Exact reruns compare deterministic content hashes and semantic fields and perform no write; changed content under the same label fails. The methodology version stored on every row must equal the version published by its label. A correction to an already-published period uses a new methodology/version label and names the existing release in `supersedes_vintage_label`. Application writers enforce the contract, while database triggers independently reject frozen updates/deletes and invalid version, period, or supersession inserts. Unnamed live Index rows remain mutable working state.
**Why:** A citation cannot identify evidence if a rerun silently changes the row behind it. A unique key prevented duplicates but the prior upsert still rewrote the cited content, and the Atlas label said `v0.2-beta` while all 17,506 rows stored `v0.1-beta`. Append-only releases, deterministic hashes, and explicit correction lineage make a cited version stable without freezing ordinary pre-publication computation.

### APR-D057 — As-published exports read the named snapshot

**Decision:** A frozen Atlas release selects rows from `country_fact_vintages` under one exact label and cutoff. Frozen value, numeric value, unit, structured value, as-of date, source ID, content hash, and method override every corresponding current source-row field. The release publishes that vintage identity and cutoff. The selected `country_facts` row may supply only descriptive fields not yet copied into the vintage table; DAT-025 owns eliminating that remaining temporal ambiguity. Alternate observations remain outside this narrow package until DAT-027.
**Why:** The earlier exporter queried active source observations, so regenerating a historical package could absorb later corrections while retaining the old release date. In the current data, 161 rights-cleared selected rows already differ from their Q1 snapshots. Joining from the immutable vintage and regression-testing a deliberately changed current row makes the as-published claim factual.

### APR-D058 — Temporal provenance has four independent clocks

**Decision:** `temporal-metadata/v1` distinguishes observation/reference year, upstream dataset release, Civica retrieval time, and Civica publication version. Writers, frozen rows, exports, APIs, codebooks, and reader labels must not substitute one for another. For the BR/CGV QoG Jan26 cross-section, the reference year is 2022, the original release is Bjørnskov-Rode regime data v6.1, the distributor release is QoG Standard Jan26, retrieval is the recorded 2026 timestamp, and Civica publication is taxonomy `2026_v1`. Historical metadata absent at the cut remains null if only a post-cut source row could supply it.
**Why:** The former BR ingest called 2025 the regime year because the original time series extended through 2025, even though every relevant Jan26 cross-section field is 2022. Release names and ingestion dates describe data handling, not the society being measured. Keeping four typed clocks prevents a 2026 download or publication from silently relabeling a 2022 political classification.

### APR-D059 — Deployments use one hash-pinned authoritative schema history

**Decision:** `drizzle/authoritative/` is the only deployable migration history. It begins with one reviewed baseline of the complete current public schema and a full catalog fingerprint. An empty database executes the baseline; an existing untracked database may adopt it only when its complete fingerprint matches exactly. A ledger outside `public` records each ordered, hash-pinned migration once. Unknown IDs, changed hashes, nonmatching adoption candidates, and post-migration fingerprint drift fail closed. The incomplete legacy history remains an archive and is never replayed. Deployment runs `db:migrate` before application build.
**Why:** The former journal could neither reconstruct the current database nor prove that production and a fresh install had the same schema. Exact adoption avoids replaying old DDL against a live schema, while the baseline, immutable hashes, ledger, fresh test, and production-shaped fingerprint make later upgrades reproducible and objectively checkable.

### APR-D060 — Country research exports preserve resolver meaning before applying rights

**Decision:** `country-research-export/v1` serializes the existing `source-precedence/v1` result rather than selecting values again. Every exported fact has one canonical row and separate alternate, projection, and rejected collections. JSON and CSV share one document builder and retain source URL/license, freshness and observation dates, upstream vintage, value and lifecycle status, method, decision trace, and dispute state. Rights filtering happens after resolution. Disallowed observations are omitted; when the selected canonical source cannot be distributed, the fact is withheld and no allowed alternate is promoted.
**Why:** Recomputing the winner from distributable sources would make a legal filter look like an empirical judgment and could give JSON and CSV different meanings. Preserving the resolver's choice, including explicit withholding, keeps the research record honest while preventing restricted source data from entering a public download.

### APR-D061 — Statement identity is closed, typed, and source-specific

**Decision:** Statement subjects use a closed registry of `constitutions`, `elections`, `government_bodies`, `jurisdictions`, and `terms`. Officeholder and cabinet claims attach to the term row, while aggregate legislature-composition claims attach to the government body. A statement identity is unique by subject type, subject ID, predicate, and source. Producers use that same source-aware identity on rerun; database checks, a polymorphic-subject trigger, and a unique index enforce the contract independently. The repair migration retained every changed or deleted prior row in `research_evidence_history`.
**Why:** Person IDs mislabeled as terms and body IDs mislabeled as party rows made provenance links look valid while pointing to the wrong entity class. Source-blind upserts also allowed one publisher to overwrite another or create rerun duplicates. Typed references and source-specific identities make statement provenance resolvable and repeatable.

### APR-D062 — Invalid numeric candidates remain evidence, not observations

**Decision:** Fact-key envelopes admit legitimate globally small values, including territory and microstate populations, areas, and GDPs. A numeric fact that cannot be parsed unambiguously or falls outside its registered envelope is persisted with `status='rejected'` and a machine-readable reason, excluded from canonical resolution, and retained with its original value and source. The CIA parser accepts only an attached leading quantity and never lets a scale word elsewhere in prose modify an unrelated year. Percentage prose with multiple or ranged values fails closed. A later valid candidate from the same source can reactivate the stable source/fact identity.
**Why:** A universal minimum would erase real small jurisdictions, while permissive parsing converted North Korea prose containing “2010” and “billion” into 2.01 trillion percent of GDP. Keeping rejected evidence preserves the diagnostic trail and supports correction without publishing nonsense or inventing a fallback.

### APR-D063 — Index source baskets publish as one atomic unit

**Decision:** The five required Index adapter paths write exclusive temporary stage documents rather than visible score rows during a full refresh. The orchestrator requires the exact adapter set, common dataset year/quarter/methodology, source-specific minimum coverage, nonoverlapping score identities, and one canonical SHA-256. Only then does one database transaction upsert ingestion metadata and dimension rows, remove stale rows within the staged dimensions, stamp every participating source, and mark the run completed. A failed adapter exits nonzero, records failed/not-run results, and performs no score mutation. Dry runs stage and validate without creating a run row or changing freshness.
**Why:** Sequential child processes previously exposed a mixture of old and new dimensions when a later adapter failed. A staging boundary and one publish transaction let readers see either the prior complete basket or the new complete basket, while the retained run ledger provides an exact operational record for both outcomes.

### APR-D064 — Fact readers must choose live state or one immutable vintage

**Decision:** Every public country fact API and research export requires `as_of=live` or the complete label of an existing immutable reconciliation vintage. Live mode reads current resolver rows, may use the current jurisdiction cache only for absent live facts, and always reports a null vintage and cutoff. Vintage mode reads only `country_fact_vintages`; missing frozen facts remain null, peer-lens fact filters use the same vintage rows, and current cache values cannot enter the response. Selection mode, label, cutoff, source retrieval horizon, and methodology versions are derived from the selected rows and travel with JSON and CSV. Shorthand, missing, malformed, and nonexistent labels fail closed.
**Why:** A static Q1 label attached to a current post-cut value creates a false citation even when both the live value and the historical snapshot are individually valid. Requiring an explicit selection makes the temporal question part of the request, while row-derived metadata and fail-closed frozen reads make the answer internally consistent and reproducible.

### APR-D065 — Reconciliation releases freeze resolver inputs before winners

**Decision:** `reconciliation-candidate-release/v1` is the release boundary from methodology v0.3-beta onward. Publication freezes every supported country-fact candidate as the exact normalized `FactRow` consumed by the resolver, with source identity, status, source payload hash when retained or an explicitly typed normalized-observation hash otherwise, adapter code hash, resolver code hash, and candidate content hash. One manifest commits candidate and winner counts and checksums. Candidates stage in resumable chunks but remain unavailable to public selectors until a database trigger verifies every candidate, winner flag, vintage row, and immutable candidate pointer, then permits one `staging` to `complete_candidates` transition. Completed candidates, releases, and winner rows are immutable. Q1 is recorded as `canonical_only_legacy`: its canonical values remain stable, but the missing historical alternate set is not reconstructed from current rows or described as replayable.
**Why:** A frozen winner does not preserve why it won. Current rows cannot recover Q1 honestly: thousands have post-cut retrieval state and many selected identities changed after the cut. Freezing the exact resolver inputs and code identities makes later replay independent of mutable source rows, while the legacy status preserves citation continuity without inventing evidence.

### APR-D066 — Indicator lineage is part of observation identity

**Decision:** CI ingestion records, CI dimension observations, Conditions observations, and indicator-history observations store indicator ID, source, upstream release, artifact hash and kind, temporal coverage, license URL, transformation ID, substitution reason, and method version. Unique identities include source and indicator. Retained publisher files use their exact SHA-256; older or API-derived batches use a deterministic normalized-batch SHA-256 and say so. The WGI Voice and Accountability coverage substitution records its reason on every affected row.
**Why:** A dimension name such as `democratic_quality` does not identify the measurement that produced a value. The old keys allowed a later source to replace another source's row. Source-and-indicator identities preserve distinct observations and make substitutions, transformations, rights, and reproducibility limits inspectable.

### APR-D067 — The current Index has no standing beyond a secondary research experiment

**Decision:** The current Civica Index remains accessible for inspection, but every public surface identifies it as research beta. API methodology metadata reports `standing=secondary_research_experiment`, `independent_validation=false`, and `atlas_dependency=false`. Navigation marks the Index Beta, the public Atlas release excludes Index output, Index bulk release remains blocked, and every Atlas jurisdiction initializes without requiring a score row. Numeric estimates and ranks may be shown only with the registered research-beta limitations; categorical grades and authoritative verdicts remain prohibited.
**Why:** Keeping a provisional composite visible can support testing, corrections, and reproducibility. Giving it the same standing as the reference atlas would overstate its evidence and make country access appear conditional on an experimental score. An explicit machine-readable and reader-visible boundary preserves the research candidate without making it Civica's identity.

### APR-D068 — The current Index release crosses every production boundary deterministically

**Decision:** `ci-beta-r5-2024-Q4` is the current Index release. Its clean-room path starts from the four declared publisher snapshots and a checked jurisdiction spine, uses canonical adapters, reproduces PostgreSQL `real` storage and text-protocol round trips, orders every dimension deterministically, applies the versioned competition-rank policy, and compares the complete output with live rows. Public and operational readers pin this version rather than selecting an ambiguous latest or archived row. The original Beta through Beta-R4 remain immutable evidence of superseded calculation or rank semantics.
**Why:** Reproduction must remain independent of database row order and numeric storage. The current proof recreates all 745 dimensions and 190 deterministic composites, including completeness and rank, with zero differences or unexplained production rows. Preserving the earlier releases records the defects without rewriting cited data.

### APR-D069 — Current Index publication requires both mandatory dimensions and three of four overall

**Decision:** `ci-missingness/v1` requires Democratic Quality and Rule of Law plus at least one of Freedoms & Rights or Corruption Control. Four dimensions produce a full estimate. Exactly three, including both mandatory dimensions, produce a visibly partial estimate whose available weights are renormalized to one. Two dimensions, any missing mandatory dimension, or more than one missing optional dimension withhold the composite. Partial estimates retain their missing dimension and are not treated as directly comparable with full estimates under equal coverage. The old six-dimension calculator is sealed to `v1.0` and cannot write a current release. Beta-R4 publishes no generic range, so the earlier Beta-R3 range multiplier no longer applies.
**Why:** The public methodology and UI described one missing optional dimension, but the calculator's latent edge case would also have published the two mandatory dimensions alone. A closed policy removes that contradiction. All 15 current partial rows already contain three dimensions and miss only Corruption Control, so they conform without rewriting a frozen score.

### APR-D070 — The Index publishes no uncertainty band it cannot justify

**Decision:** Beta-R4 replaced the generic same-spread Monte Carlo calculation with a deterministic rounded weighted composite and null lower and upper bounds; Beta-R5 carries that posture forward. The checked current-release uncertainty audit records that V-Dem offers posterior intervals and WGI offers model-based standard errors, but current adapters retain neither; Freedom House offers no per-country probability distribution, and the CPI adapter retains no usable distribution. Current usable released uncertainty coverage is therefore 0 of 745 input rows, and no covariance model is available. A future range requires retained source-specific uncertainty, an explicit dependence model, calibration evidence where a target exists, and a new methodology version.
**Why:** Assigning every source the same invented spread and treating conceptually overlapping inputs as independent manufactured precision. Removing the range is more informative than displaying a reproducible but invalid interval. The Index remains an active research-beta candidate; this decision narrows its claims rather than retiring it.

### APR-D071 — Published score ties share competition rank

**Decision:** `ci-rank/competition-rounded-score-v1` ranks the published integer composite using competition ranking. Equal scores share rank, and the next rank skips the positions occupied by the tied group. Jurisdiction ID provides deterministic nonordinal display order within a tie and never breaks it. Beta-R5 stores this policy's ranks, the API identifies the ranked quantity and tie method, and reader surfaces say “Tied” or “Shared rank.” Rank intervals and instability remain explicitly not estimable while the current release lacks a valid score-uncertainty model.
**Why:** Beta-R4 assigned `i + 1` after an ID tiebreak, so countries with identical published estimates received different ordinal positions unsupported by the score's precision. In the current 190-score release, 61 score groups contain ties. Shared competition ranks remove the false distinction without inventing a rank-uncertainty interval.

### APR-D072 — Longitudinal Index research starts from an immutable native-scale panel

**Decision:** `ci-research-panel-2000-2024-v1` freezes a private 2000–2024 grid of 194 current sovereign jurisdictions, five source series, and 24,250 jurisdiction-year-indicator cells. Observations remain on their source-native scales with identity transforms; every cell records source, vintage, unit, uncertainty availability, revision posture, and explicit observed or missing status. Missing cells remain missing with typed reasons: no carry-forward, nearest-year fill, or freshest-value substitution is permitted. The panel uses the captured releases' currently harmonized historical series rather than claiming to reproduce every value as originally published. Completed release metadata and rows are database-immutable and committed by deterministic row, coverage, and temporal-break hashes. Exact values stay private because the source basket has mixed and pending redistribution rights; checked artifacts expose only metadata and aggregate coverage.
**Why:** A longitudinal evaluation is only meaningful when time, source identity, gaps, revisions, and comparability breaks are preserved. A rectangular grid with explicit absences prevents later analyses from silently selecting convenient years or current values. Freezing the research input before candidate selection also makes the coming tournament auditable without publishing data Civica may not redistribute.

### APR-D073 — Original Civica measurement must add provenance-native or meta-measurement information

**Decision:** `civica-original-measurement-charter/v1` governs the Index tournament. Eligible original work measures auditable institutional facts or the measurement ecosystem itself; relabeling, normalizing, weighting, or averaging established governance judgments is not original measurement. Each candidate declares one unit and evidence cadence, remains descriptive absent a separate preregistered causal design, competes against the strongest coherent simple baselines and the source-native dashboard/no-score option, and receives no incumbency advantage. It must pass both an information-novelty test and a preregistered user-task test. Overall country verdicts, grades, traffic lights, and overall ranks are prohibited. No winner is an acceptable tournament result. Required-gate failure twice consecutively retires a published measure; serious rights, verifiability, or harm failures can suspend it immediately.
**Why:** Better engineering cannot give derivative arithmetic new empirical content. Civica's distinctive evidence lies in provenance, institutional records, source disagreement, revisions, and coverage. Binding future candidates to those strengths permits creative measurement without recreating the same totalizing country score under a new name, while explicit failure rules prevent a favored idea from surviving by moving its thresholds.

### APR-D074 — Six materially distinct candidates enter specification, with dashboard/no-score as the floor

**Decision:** `civica-index-candidate-set/v2` defines six candidate kinds: K0 source-native dashboard, K1 hardened derivative composite, K2 measurement concordance, K3 power and transfer fact ledger, K4 constitution-to-practice evidence pairings, and K5 institutional constraint map. Each has a distinct construct and unit and declares inputs, transforms, missingness, uncertainty, versioning, normative choices, expected value, presentation, validation, and retirement. K0 is the reference floor rather than an original measurement claim. K1 receives a fair test but no incumbency advantage and uses the exact Freedom House PR+CL ratings input. K2–K5 cannot aggregate into a hidden country-quality grade.
**Why:** Competing only over weights would predetermine another derivative composite. This set tests six different propositions: whether presentation alone is enough, whether the existing summary adds utility, whether source disagreement is useful, whether living institutional facts are useful, whether paired evidence is useful, and whether formal power relations can be compared reliably. Keeping their units and claims separate makes a genuine no-winner decision possible.

### APR-D075 — Provenance and institutional structure are mandatory alternative families

**Decision:** The tournament candidate set fails validation unless it contains a provenance-native disagreement or fact candidate and a distinct institutional-structure candidate. K2 Measurement Concordance uses named-rater disagreement, common coverage, source dependence, and retained uncertainty; K3 Power and Transfer Ledger uses statement-level institutional facts. K5 Institutional Constraint Map uses sourced formal-power relations without assigning value to their number or arrangement. Each family must carry an explicit boundary against aggregation, ranking, scoring, or country-quality inference.
**Why:** Civica's strongest original assets are the evidence relationships that conventional composites flatten. Making these families mandatory prevents future revisions from quietly deleting the hard alternatives and returning the tournament to several versions of a governance-quality average. The anti-grade boundary ensures that a graph or disagreement statistic cannot become the same verdict under a less obvious label.

### APR-D076 — The Index tournament is locked before winner-selecting analysis

**Decision:** `civica-index-tournament-preregistration/v2`, registered at 2026-07-11T09:31:50Z before outcome inspection, pins the corrected candidate, charter, panel, and registration-base commits; the panel's three integrity hashes; six candidates and six baselines; 2000–2016 development, 2017–2020 validation, and 2021–2024 final temporal holdout; deterministic SHA-256 geographic folds; six noncompensating gates; candidate thresholds; subgroup and sensitivity plans; no-imputation missingness; exclusions; Holm-confirmatory and BH-exploratory multiplicity rules; a simplicity tie-break; and a valid no-winner outcome. V1 remains preserved. K1 cannot claim original information if its public inputs reproduce it, but may remain a bounded derivative beta if it demonstrates meaningful reader utility and clears every other applicable gate.
**Why:** Thresholds chosen after seeing results are descriptions, not tests. Pinning outcomes, code, inputs, splits, comparisons, and failure rules before analysis makes later null results credible and prevents a favored candidate from moving to a more convenient sample. Separating K1's originality and utility decisions keeps it in a fair contest without granting derivative arithmetic an originality claim it cannot earn.

### APR-D077 — Four common baselines share one split and output contract

**Decision:** `civica-index-baselines/v2` implements B0 source-native/no-score, B1 native V-Dem LDI, B2 equal-weight fixed common-scale mean, and B3 first correlation-matrix factor against corrected panel v2. B0 retains every one of the 4,850 jurisdiction-years, including fully missing rows. B1 emits only observed V-Dem values. B2 and B3 require all four declared governance sources and never impute. B3 fits means, standard deviations, and its deterministic positive-orientation loading vector on joint development rows only; validation and final holdouts cannot influence it. Every method emits the same unit, split, source, missingness, scale, and method-version envelope. Private outputs are represented in Git only by counts and SHA-256 values because the panel has mixed rights.
**Why:** Candidates cannot demonstrate added value against weak or inconsistently evaluated comparators. A shared interface prevents a baseline from receiving easier missingness or split rules. Keeping B0's empty country-years visible also prevents reference-product coverage from looking better by dropping the places with no available observation.

### APR-D078 — The tournament panel preserves every exact K1 source-indicator identity

**Decision:** `ci-research-panel-2000-2024-v3` supersedes but does not mutate v2 or v1. V2 replaced `fh_total_score` with the exact `pr_cl_total` input used by K1 from the captured Freedom House workbook at SHA-256 `d6ac861af6e7dcea7e870e39ddbcd2925730a653c1466f8992a7d0005f53be88`; v3 adds WGI Voice & Accountability from the captured WGI workbook at SHA-256 `25a2f9eabb90b0092973392c0b31571aa58b691cc5786292e504b52f693e1eb8`. Democratic Quality uses V-Dem LDI when observed, otherwise WGI VA, and never averages them. Freedom House 2000–2005 and WGI 2001 remain typed structural gaps. Candidate set, preregistration, and baselines advance to v3 before outcome analysis. All prior artifacts remain immutable evidence.
**Why:** Publisher identity alone is not a measurement identity. Freedom House total score differs from PR+CL ratings, and WGI Rule of Law differs from WGI Voice & Accountability. Conflating either pair changes the candidate while preserving plausible labels. Source-plus-indicator keys and an explicit primary/fallback rule prevent a silent overwrite and make K1's longitudinal calculation the same declared method as the current release.

### APR-D079 — K1 is the exact current composite under the common tournament contract

**Decision:** `k1-current-composite-tournament/v1` reuses production's fixed-bound scoring function, 0.27/0.26/0.23/0.24 weights, `ci-missingness/v1`, null score bounds, and competition ranking. Its five possible input identities include V-Dem first and WGI Voice only as fallback; WGI Rule of Law remains separate. Two explicit internal-to-publisher aliases reconcile `fh_pr_cl_sum` to `pr_cl_total` and `CPI_SCORE` to `score` without changing values. K1 reads panel v3, uses the same frozen splits as every baseline, receives no special threshold, and publishes no interval until source-specific uncertainty and dependence are retained. Its private 2000–2024 output is hash-frozen; its engine must reproduce every current Beta-R5 score and rank.
**Why:** A fair tournament needs the incumbent's strongest correct form, not a straw version and not a subtly different historical proxy. Sharing production functions prevents formula drift, while the isolated input and output contract prevents K1 from reading favorable labels or held-out results. Explicit aliases resolve storage vocabulary without pretending distinct measurements are interchangeable.

### APR-D080 — K2 remains a raw concordance research prototype after development fragility

**Decision:** `k2-measurement-concordance/v1` compares V-Dem LDI, WGI Voice & Accountability, and Freedom House PR+CL within exact annual common coverage for one broad democratic-accountability construct. It emits named within-year percentile placements, range, and IQR, requires all three raters, keeps within-source uncertainty absence separate from rater dispersion, and states that publisher separation is not evidentiary independence. Development-only diagnostics cover 1,208 outputs: midpoint distance explains 9.84% of spread, below the 70% artifact ceiling, but deleting one source changes the spread tercile for 65.65%, far above the 15% stability threshold. Validation and final holdouts remain sealed; external known-case labels remain pending. K2 cannot be promoted as a stable highlighted concordance classification on current evidence, though named placements may remain useful in the no-score dashboard.
**Why:** The prototype adds visible information that averaging removes, but a three-rater range is mechanically sensitive to which rater is omitted. Preserving the adverse development result prevents an attractive graphic from being mistaken for a reliable measure. Separating the raw dot strip from a categorical concordance summary leaves room for useful source comparison without relaxing a preregistered gate.

### APR-D081 — K3 publishes a rulebook before it publishes transfer claims

**Decision:** `k3-power-transfer-ledger/v1` currently derives only sourced current-executive tenure states at a fixed as-of date. The public rulebook defines chief-executive selection, electoral alternation, person and coalition continuity, indirect selection, interim and collective offices, disputed claims, tenure, term limits, missingness, and nonclaims. A prototype row exists only with a dated term and statement URL. Current data yield 168 private rows: 117 observed executive identities and 51 contested; 26 sovereign jurisdictions lack an eligible row. Historical transfers and term-limit states remain uncomputed because no ended predecessor chain, validated election-to-term link, or coded constitutional term history exists. No score or rank is permitted. Independent coding, citation, historical-overlap, and prospective freshness tests remain preregistered and unrun.
**Why:** A start date alone cannot prove how power changed hands, and a current officeholder cannot establish a term-limit count. Publishing those inferences now would turn data absence into political judgment. The bounded prototype tests source tracing and executive-identity rules while making the missing historical infrastructure visible enough to plan and review.

### APR-D082 — K4 pairs narrow constitutional topics only with practice-specific measures

**Decision:** `ci-k4-practice-panel-2000-2024-v1` freezes V-Dem v15 freedom of expression and alternative information, high-court independence, and clean-elections series before K4 outcomes are calculated. The release retains publisher credible bounds, explicit missingness, exact archive and embedded-codebook hashes, and current-harmonized-backcast status. It maps only expression/press/opinion, judicial independence, and free-election constitutional topics. LDI, Freedom House total, and WGI Rule of Law cannot substitute. Exact values remain private pending redistribution review. Clean-election values retain V-Dem's election-regime repetition and backfill caveat.
**Why:** A constitution-to-practice pairing is interpretable only when both sides address approximately the same construct. Broad governance composites would make the apparent gap depend on unrelated institutions. Freezing the narrow publisher inputs, uncertainty, and semantic limits before scoring prevents convenient remapping after results are visible.

### APR-D083 — K4 topic matches are blind-coding candidates, not constitutional findings

**Decision:** `k4-constitution-practice-pairings/v1` emits one nonaggregated row per sovereign jurisdiction and frozen construct. It preserves full tagged excerpt HTML and V-Dem v15 point estimates with credible bounds, but marks every tagged constitutional match as pending blinded coding. Topic presence alone never becomes a commitment-strength value. The engine has no gap, hypocrisy, score, grade, rank, tier, or traffic-light field. Two independent coders must reach alpha 0.80 before adjudication, after which a constitutional scholar must judge at least 90% of a stratified sample semantically fair. Until both gates pass, the output is a private coding packet rather than a public comparative finding.
**Why:** Constitute ontology tags identify relevant passages, including restrictions, exceptions, and structural references; they do not establish that a constitution makes the same substantive promise measured by the practice series. Keeping the machine join provisional prevents a convenient text tag from being mistaken for legal interpretation.

### APR-D084 — K5 ontology matches nominate coding work but assert zero graph edges

**Decision:** `k5-institutional-constraint-map/v1` uses a closed relation-candidate taxonomy over exact Constitution Explorer passages and the tournament's outcome-free geographic split. Topic semantics may nominate a relation class and obvious target institution, but an unspecified source or target stays unspecified. Every extracted row remains pending double-blind coding. Only post-agreement adjudicated rows with named endpoints may become directed graph edges. The current release publishes zero edges and no count, weighted total, score, rank, grade, or quality judgment.
**Why:** Constitutional topic metadata is useful for finding likely clauses but cannot identify every legal actor, condition, shared power, or exception. Treating those tags as completed edges would manufacture comparative-law data. A private coding packet preserves their retrieval value while making legal interpretation and external review explicit prerequisites.

### APR-D085 — Every candidate reports through one split-aware evaluation envelope

**Decision:** `civica-tournament-evaluation-interface/v1` is the common artifact-level contract for K0 through K5. Each implementation reports its unit and output kind, exact frozen inputs, possible/emitted/missing accounting where the universe is enumerable, development/validation/final-holdout coverage, evidence coverage, uncertainty posture, deterministic output hash, private-value location, label-access state, and validation state. K3 and K4 now carry the preregistered geographic split in every output row. The suite cannot compute held-out outcome metrics or select a winner.
**Why:** Isolated code is not a fair tournament if candidates silently use different folds, omit missing units, or describe uncertainty differently. A small shared envelope makes those differences explicit while allowing fundamentally different outputs—dashboards, estimates, ledgers, pairings, and coding candidates—to retain their native semantics.

### APR-D086 — The current dimensions share a level factor, not a single change factor

**Decision:** `civica-index-dimensionality/v1` finds that PC1 explains 87.3% of pooled country-year variance and 88.1% of between-country variance, compared with 52.5% of within-country variance and 35.9% of consecutive annual changes. The level structure is stable across annual and broad time slices, while region and current-regime strata differ in strength. K1 may be tested as a derivative summary of cross-country levels. Civica cannot cite the level PCA as evidence that annual Index movement measures one longitudinal construct.
**Why:** Persistent differences between countries dominate the pooled correlation structure. Removing country means or differencing consecutive years removes much of that common variation. Treating a strong pooled factor as proof of coherent change would confuse stable country ordering with synchronized institutional movement.

### APR-D087 — HDI is a limited external correlate, while Index inputs are mechanical diagnostics

**Decision:** `civica-index-validity-preregistration/v1` freezes five hypotheses before validity correlations are calculated. HDI supplies limited level, annual, change, and undesired-association checks for K1 and K2. An association that is too high can flag development confounding rather than stronger validity. Correlations with V-Dem, WGI, Freedom House, and CPI are reported as mathematically induced diagnostics and cannot pass a validity gate. K3–K5 remain insufficient until their construct-matched external labels exist.
**Why:** A composite cannot validate itself by correlating with its ingredients. HDI is independent of the formula but only adjacent to the governance construct, so both weak association and near-equivalence are informative problems. Declaring that boundary before calculation prevents favorable correlations from being relabelled after inspection.

### APR-D088 — Limited HDI checks pass without conferring broad validity

**Decision:** Under the frozen validity protocol, K1's country-mean association with HDI is 0.667 and its median annual association is 0.658, inside their declared bounded ranges. Consecutive K1 and HDI changes correlate 0.019, and K2 spread with HDI correlates −0.078, clearing the two declared discriminant/undesired-association checks. K1 input correlations of 0.880–0.960 remain mechanical diagnostics. K3–K5 stay insufficient pending construct-matched labels.
**Why:** The results support a limited relationship between governance-rating levels and human development while showing that their annual changes are distinct. HDI neither defines governance nor validates legal and institutional candidates. Preserving the limited scope prevents four passing checks from becoming a blanket claim that the Index or tournament is validated.

### APR-D089 — K1 fails original information while remaining eligible for a derivative-utility test

**Decision:** On the frozen complete final holdout, a development-fitted four-public-input model reproduces K1 at R² 0.99985, and the equal-weight baseline reaches 0.99977. Both exceed the preregistered 0.90 originality-failure boundary. K1 cannot qualify as an original Civica measurement. It may remain in the tournament only as a clearly derivative convenience summary until the separate human utility, reliability, coverage, misuse, rights, and reproduction gates decide whether that narrower role has value.
**Why:** Nearly exact held-out reconstruction by a simple mean shows that the weighting and transformation layer adds negligible independent information. Easy reproduction is desirable for transparency but adverse for originality. Keeping the utility question open respects the possibility that a derivative summary can save readers time without confusing that convenience with new measurement.

### APR-D090 — Longitudinal validation uses BR changes and real source-edition revisions

**Decision:** `ci-longitudinal-validation-labels-2000-2022-v2` freezes the official QoG Jan26 BR democracy time series on the sovereign grid, with Jan24/Jan25 editions retained for label-revision comparison. V-Dem Core v14 and v15 archives are hash-pinned for K1 source-revision sensitivity. Missing labels remain missing and all values stay private. The zero-observation v1 parser attempt is preserved; v2 corrects QoG's `0.0/1.0` serialization under a new immutable release ID.
**Why:** Responsiveness needs independently dated changes, and revision sensitivity needs more than one real publisher vintage. Current cross-sections and a single harmonized backcast cannot supply either. Preserving the failed ingestion also proves that input corrections create new releases rather than rewriting inconvenient history.

### APR-D091 — K1 responds to BR transitions, while both scores and labels remain revision-sensitive

**Decision:** K1 clears the frozen direction, magnitude, lead/lag, and quiet-noise tests on 55 usable BR transitions: 74.5% direction accuracy, five-point median signed movement, transition-year peak, and one-point quiet median. Isolated V-Dem v14/v15 revisions clear the score-stability limits but change 526 rounded scores. The BR benchmark fails its longer Jan24/Jan26 edition-stability gate at 84.9% common-window Jaccard, while Jan25/Jan26 reaches 99.2%. Every result must name both score-input and BR-label editions.
**Why:** The event response is evidence that K1 is not merely inert, but it does not erase the weak common factor in annual changes or the derivative-score finding. Real publisher revisions alter both predictor and benchmark histories. Treating either as timeless would turn version changes into apparent political change.

### APR-D092 — Final-fold evidence confirms K1 and K2 failures; small subgroups stay unestimated

**Decision:** The preregistered final-fold audit confirms K1's original-information failure at R² 0.99985 and K2's stability failure at 63.2% drop-one-rater classification change. K3–K5 remain insufficient without external labels. The geographic holdout contains 25 jurisdictions and no continent or current-regime subgroup reaches n=30, so subgroup performance estimates are suppressed rather than pooled, extrapolated, or presented without adequate support.
**Why:** A held-out result matters only if thresholds and folds remain fixed, including when it confirms an adverse development finding. Reporting small-cell counts without unstable performance numbers preserves the geographic test's limits and leaves subgroup fairness to a design with adequate samples.

### APR-D093 — Composite uncertainty sensitivity retains published bounds and explicit absence

**Decision:** `ci-k1-uncertainty-inputs-2024-v1` freezes V-Dem credible bounds, WGI 90% intervals for both K1-related series, CPI confidence bounds, and Freedom House's absence of a per-country probability distribution. Every source remains on its native scale with exact bytes and rights. The release is for scenario sensitivity only. It cannot support a calibrated composite confidence interval because one input lacks a distribution and cross-source covariance is unknown.
**Why:** Treating every source as equally noisy or independent would manufacture precision. Retaining what publishers actually provide makes independence and perfect-correlation scenarios reproducible while keeping the unmeasured Freedom House component visible.

### APR-D094 — Indicator and transformation choices dominate K1 sensitivity, not near-equal weights

**Decision:** The full 2024 sensitivity grid finds that equal and full-panel PCA weights move 95% of ranks by no more than three places. Dropping a dimension can move the 95th percentile by 23–33 places; percentile normalization and median aggregation move it by 14; WGI-for-V-Dem substitution moves it by 11. Publisher-bound dependence stresses move the median rank by one and the 95th percentile by about three to four. Exploratory imputation reaches one additional country but materially changes top-decile membership and remains prohibited.
**Why:** The current method's main normative choices are which judgments enter and how their scales are combined. Fine differences among near-equal weights contribute little. Publishing the larger specification effects prevents the PCA weight decimals from implying a level of empirical necessity the data do not support.

### APR-D095 — Four publishers do not constitute four independent evidence streams

**Decision:** Describe K1 as a Civica transformation of overlapping third-party governance assessments. Do not call the four inputs independent sources, independent corroboration, or original Civica country measurement. Publisher-level leave-one-out effects remain reportable. Upstream-family leave-one-out is unidentifiable unless WGI and CPI can be recomputed without shared constituents.
**Why:** The WGI source workbook directly includes V-Dem and Freedom House fields, while WGI and CPI share Freedom House, EIU, and Bertelsmann families. All K1 observations are third-party, the first level component explains 87.3% of complete-panel variance, and public inputs reconstruct the score with held-out R² 0.99985. Pretending the published aggregates are independent would exaggerate novelty and precision.

### APR-D096 — K1 clears only the narrow mechanical evidence-scarcity test

**Decision:** Retain K1's no-imputation publication rule and visible source counts. The frozen 2024 audit does not find that its actual three-source pattern mechanically grades missing evidence as worse governance: masking CPI raises the median score by one and 33.9% move downward, below the failure rule. Do not extend this result to subgroup accuracy or consequential fairness; those remain unestimable without external truth and adequately sized cells.
**Why:** Publication reaches 193 of 194 sovereign states, but missingness clusters among small states and rows without the media-environment input, and publisher-bound coverage is lower there. The three-source group has a higher median score than the complete group. This rejects the specific automatic-poor-score failure while preserving the more important coverage and uncertainty warnings.

### APR-D097 — The current K1 presentation fails misuse resistance without preempting disposition

**Decision:** K1 may remain versioned research during the tournament, but its current default league-table presentation fails G5. It cannot be recommended as a country ranking, framed as best/worst governance, exposed for consequential decisions, or described as original or independently corroborated. Final retirement or redesign remains IDX-025/026's decision after the remaining gates.
**Why:** The live table defaults to descending K1, plausible specifications move many ranks by 10–33 places, no calibrated composite interval distinguishes adjacent positions, and the API-ready number invites stripped-context media and policy reuse. Historical editions revise scores, while thinly observed states carry less uncertainty information. These are presentation failures with concrete mitigations, not proof that every bounded derivative research use is impossible.

### APR-D098 — Source-native evidence is the minimum viable governance comparison product

**Decision:** The Governance Evidence Dashboard is K0's reader-facing floor product. It displays the five frozen publisher observations separately, on native scales, with exact ownership, definition, direction, vintage, missingness, uncertainty posture, provenance, and rights. It has no Civica composite, grade, rank, or country-quality verdict. Its JSON download is outside the stable v1 API and fails closed by withholding values whose public redistribution is not authorized while retaining direct publisher links.
**Why:** Readers can compare established assessments without Civica manufacturing precision or implying independent corroboration. Separating the experimental download from the stable API prevents a tournament fixture from acquiring an accidental compatibility promise, while the rights filter preserves useful metadata without redistributing blocked observations.

### APR-D099 — Tournament evidence ships as one immutable, no-winner package

**Decision:** `civica-index-tournament-results-v1` is the canonical evidence bundle for IDX-025. One command validates K0 and regenerates K1–K5, all baselines, the common evaluation envelope, and every registered confirmatory result. The manifest locks 22 artifacts, the complete analysis code tree, runtime and dependency environment, deterministic seeds, 17 canonical logs, tables, figure, and an error ledger. It contains no exploratory artifact and explicitly selects no winner. Restricted country observations remain outside the bundle.
**Why:** A disposition is credible only if adverse, insufficient, and pending results reproduce beside favorable ones under the frozen protocol. Hashing the code and environment as well as outputs prevents a later implementation change from masquerading as the preregistered run. Keeping exploratory work in a new labelled release makes threshold changes visible rather than silently rewriting the result set.

### APR-D100 — No Index candidate wins on current confirmatory evidence

**Decision:** `civica-index-tournament-confirmatory-decision-v1` applies all 24 preregistered thresholds. Eight pass, K1 originality and K2 stability fail, and 14 require evidence that does not yet exist. K0 remains the reference floor but awaits its human comprehension test. K1 cannot be described as original measurement; its narrower bounded-derivative use remains unresolved until the qualified-reader crossover, and its current league-table presentation has already failed the misuse audit. K3–K5 remain prototypes pending their declared coding and external-review gates. No winner is selected.
**Why:** The protocol makes every threshold noncompensating. K1's 0.999847 public-input reproduction R² crosses the 0.90 originality failure boundary, and K2's 63.2% drop-one-rater change exceeds its 15% maximum. Favorable results elsewhere cannot cancel those findings. Pending human evidence also cannot be counted as a pass. The simplicity rule therefore has no qualifying tie to resolve, though K0 retains the declared preference for any later unresolved tie.

### APR-D101 — The dashboard is the public product; K1 remains preserved research

**Decision:** `civica-index-disposition-2026-07-v1` selects the source-native Governance Evidence Dashboard for public comparison. K1 is retained with its code, frozen inputs, results, and failures, but it is not publicly recommended and cannot claim original measurement. Permanent research retirement is not selected while bounded derivative utility remains untested. Reconsideration requires the frozen reader utility result, a presentation that passes the misuse gate, and renewed reliability, coverage, rights, and reproduction checks. K2–K5 require their declared external gates.
**Why:** The dashboard already passes exact source fidelity, provenance, and rights checks without turning overlapping publisher judgments into a Civica verdict. K1's originality and current-presentation failures rule out its existing public role, but they do not answer whether a derivative summary saves qualified readers meaningful time. Preserving that narrower test respects the owner's concern about premature retirement without asking the public to bear an unsupported ranking claim.

### APR-D102 — Public comparison surfaces use source-native evidence; composite machinery becomes research-only

**Decision:** Implement `source_native_dashboard_only` across every public consumer. Governance Evidence leads desktop/mobile navigation and the homepage. Country data and compare render the same five native publisher observations. Rankings retain only source-reported reference measures. Atlas removes the Civica Index choropleth and query. The general country API removes its bundled composite. The six dedicated Index endpoint families remain readable only through 2026-07-31 with deprecation, sunset, and successor headers, then return `410 Gone`. Legacy score widgets return an immediate `410` replacement notice and no empirical value. The research-status and methodology pages preserve the formula, frozen results, failures, and reconsideration criteria. Schema, calculation code, frozen releases, and research-only components remain intact.

**Why:** The selected product cannot coexist with a public leaderboard, map layer, embed, or convenient general-API field that silently recreates the rejected semantics. Removing those consumers is different from deleting the research: preservation supports reproduction and a future qualified-reader test, while the public product stops implying that Civica recommends a country-quality score. A single fail-closed validator now scans the UI, APIs, Atlas, embeds, sitemap, rights, release exclusions, and claim registry so later work cannot revive the composite accidentally.

### APR-D103 — One rights-safe packet binds the selected product and the complete no-winner record

**Decision:** `governance-evidence-review-packet-2026-07-v1` is the canonical replication and external-review input for the selected source-native product. It freezes the construct, five-row codebook, source/input release, implementation and environment, transformations, missingness, publisher uncertainty posture, validation, sensitivity choices, subgroup limits, known limitations, citation, exact reproduction commands, and ten neutral reviewer questions. The same manifest incorporates every artifact from the no-winner tournament package plus the decision, adopted disposition, misuse audit, failure ledger, rights contract, and public migration evidence. GOV-014 must consume this versioned bundle unchanged; reviewer findings are new evidence, not edits to the packet.

**Why:** Reviewing only the dashboard could hide the failed composite evidence, while reviewing only the tournament could omit the actual selected product. A single checksummed inventory gives reviewers both without redistributing restricted observations or implying endorsement. Binding the exact npm command map and package lock makes the workflow inspectable and fail-closed when code, inputs, or documentation drift.

### APR-D104 — Failed and inconclusive Index candidates remain immutable research, never latent product defaults

**Decision:** `civica-index-research-archive-2026-07-v1` preserves K1–K5 as non-recommended research. It physically bundles the exact 72-file tournament code snapshot from commit `577dca29d816a0c781281ba843ad577e326e3d67`, binds all 22 tournament artifacts, retains both failed thresholds and all 14 insufficient-evidence results, and records a reason and artifact map for each candidate. Restricted country-level publisher observations remain outside the archive. Revival requires a new version, preregistered validation, retained adverse results, a new disposition, and public quarantine/claims checks; this archive is never mutated into a pass.

**Why:** A manifest that points only at the current working tree would lose the exact implementation as later code changes, while deleting failed candidates would invite future teams to repeat hidden dead ends. A compact code archive plus hashed result references preserves the scholarly record without keeping rejected score semantics live. The build now fails if an archived candidate becomes recommended, a failure/null result disappears, artifact bytes drift, or the selected public product changes silently.

### APR-D105 — Index change control is an append-only semantic snapshot chain

**Decision:** The Index change registry fingerprints 63 classified semantic files across input, transform, weight/model, missingness, uncertainty, band/rank, and presentation categories. Any drift requires an appended record with a genuinely new version, exact changed paths/categories, updated documentation, public registry, release note, migration plan, golden test, and contract test. Evidence files must be new or changed relative to the prior record. CI executes the record's required validators; a future transform/model record must also name a new version-specific Index validator. New unclassified `src/lib/ci` modules fail closed.

**Why:** A checklist alone cannot stop a later agent from changing a weight, source, uncertainty rule, or UI interpretation while retaining the old version label. Hashing the complete semantic surface makes undeclared changes observable, while an append-only chain keeps prior methods reproducible. Requiring changed evidence, not merely existing paths, closes the common loophole of pointing a new change at stale documentation or tests.

### APR-D106 — Every Index read is selected by a closed release contract

**Decision:** `civica-index-research-selection-2026-07-v1` binds Beta-R3, Beta-R4, and Beta-R5 to an exact release id, methodology, quarter, vintage, source-indicator identities, publisher artifact hashes, ingestion transform, composite algorithm, fallback priority, and display transform. Calculations, research queries, peer distributions, and deprecated score APIs select by release id. An optional quarter may only confirm that release; it cannot widen the selection. Unknown or mixed rows fail instead of being silently relabelled. Existing stored releases remain unchanged.

**Why:** Methodology and quarter alone do not prove that a dimension row came from the intended source artifact or transform, and the former country endpoint omitted even the methodology predicate for dimensions. A closed release contract permits archived methods to coexist while preventing a source revision, fallback, display conversion, or later method from entering a requested release accidentally. The append-only IDX-030 record now protects all database and API consumers as well as the selector itself.

### APR-D107 — The current historical Index rows are backcasts, not historical publications

**Decision:** Civica uses the closed `as_published_release` and `harmonized_backcast` series vocabulary. An as-published release requires its real publication cut, calculation time, method, and a citation that names the publication year separately from the reference period. A backcast has a later calculation time and no invented historical publication cut. The eight method/quarter groups now stored in `ci_composite_scores` cover 2023-Q4 or 2024-Q4 but were calculated in 2026, so all eight are classified as harmonized backcasts. The current database contains no genuine historical as-published Civica Index release.

**Why:** A reference year describes the observations; it does not date the Civica computation. Labelling a 2026 calculation over 2023 inputs as a 2023 as-published vintage would create a false historical record. API and UI consumers can request either series type, but the unavailable as-published state remains empty and explicit until Civica has a real publication cut to preserve.

### APR-D108 — The n=46 PCA is a historical weight recipe, not construct validation

**Decision:** Complete IDX-037 through its claim-narrowing path. The Phase 5.3 run remains the exact arithmetic record for the archived Beta weights: 46 complete country profiles from one 2023 cross-section, squared PC1 loadings, and a documented rounding adjustment. Its correlations and component structure apply only to that sample. Public prose cannot use it to validate a universal governance factor, longitudinal change, broader-country stability, or the proposed Administrative Capacity dimension. The later frozen temporal PCA remains separate evidence and shows a much weaker common component within countries and across annual changes.

**Why:** The completed temporal analysis covers four inputs, not the proposed fifth indicator, and it does not supply a five-variable rotation. Treating it as the missing fifth-dimension analysis would substitute a different test. Preserving the old numbers while tightening their interpretation keeps the historical calculation reproducible without claiming evidence that Civica has not produced.

### APR-D109 — Pulse numeric effects are API-only experimental research

**Decision:** Adopt `pulse-numeric-publication/api-only-experimental-v1`. Active reader routes present the Pulse event ledger without numeric delta panels, and bulk Atlas exports omit Pulse numeric effects. The versioned country-dimensions API may continue to expose named per-dimension deltas under method `pulse-v2.1-beta` only when its metadata says `experimental`, `public_experimental`, no scalar score, no completed current-production backtest, and no independent validation. The dormant reader component is hardened but is not mounted. A separate executable `omit` policy keeps complete removal available if later validation or the PUL-029 disposition requires it.

**Why:** The event ledger is the interpretable research product today. Keeping the deltas off ordinary reader and bulk-download surfaces prevents them from functioning as a de facto country score while preserving a narrow machine-readable research interface for testing. Encoding both public states makes future removal a versioned policy change instead of an improvised route-by-route cleanup.

### APR-D110 — Pulse measures a documented event record, not a country condition

**Decision:** Adopt `pulse-ledger-charter/v1`. The ledger unit is one versioned, evidence-linked record asserting an identifiable occurrence affecting a jurisdiction&rsquo;s domestic governing institutions at a stated event date. Articles, source counts, model votes, country-days, numeric deltas, and country-quality labels are not units. Six inclusion and six exclusion rules govern admission; low observation and no qualifying event observed remain distinct. The charter binds target users, prohibited uses, eligible source classes, subject-attribution and temporal limits, non-claims, observability limits, success gates, and independent suspension/retirement triggers. No-value is an allowed result.

**Why:** Without a fixed unit, Pulse can drift between a news monitor, an article counter, a country score, and a claim about unobserved stability. A narrow event-level charter makes later ontology, retrieval, clustering, attribution, coding, and evaluation tasks test the same object. It also makes failure actionable: numeric effects can retire without deleting a useful evidence ledger, while the ledger itself can be suspended or retired when evidence identity, observability, rights, or preregistered performance gates fail.

### APR-D111 — Pulse annotations may be multi-label, but every label needs its own evidence

**Decision:** Adopt `pulse-event-ontology/v3.0` as the research annotation and evaluation codebook. It carries forward the 61 production concepts across five dimensions while separating event disposition, category, facet, construct-specific effect direction, descriptive severity, evidence, rationale, candidate labels, and ambiguity. Several labels may describe one event only when they concern distinct evidenced facets. Same-facet duplicates, mutually exclusive outcomes, and generic/specific double coding fail closed. Lawful events may be recorded without an overall value judgment, and downstream consequences cannot be inferred from an initiating event. Production remains on single-label taxonomy v2.0 until a versioned schema, prompt, review, API, stored-row, and evaluation migration lands.

**Why:** A single category loses real institutional complexity, while unrestricted multi-labeling would double count consequences and turn assumptions into data. Facet-level evidence and explicit abstention preserve complexity without weakening the audit trail. Keeping production status separate from codebook adoption prevents a documentation-only change from masquerading as a completed migration.

### APR-D112 — Pulse stage identity is immutable, and unknown history stays unknown

**Decision:** Adopt `pulse-pipeline/versioned-lineage-v1`. Each ingest, cluster, classification, corroboration, review, and score attempt receives an immutable content-addressed run identity naming every applicable methodology, ontology, pipeline, algorithm, prompt, source-basket, source-ID, provider/model, and upstream-run axis. Rows point to the runs that created or decided them. Retained pre-PUL-004 rows point to six fixed legacy stage records whose unknown axes remain `legacy_unversioned`; migration never assigns a current version by inference. API version sets explicitly refuse single-series comparability for legacy or mixed identities.

**Why:** A methodology label on only the final event cannot reveal whether retrieval, clustering, a prompt, a provider, source coverage, review, or scoring changed. Immutable stage records preserve the exact computation graph while letting current-state pointers advance. Explicit legacy identities keep historical rows queryable without falsifying their provenance, and the fail-closed series flag prevents an analyst from treating unlike methods as one continuous measurement.

### APR-D113 — A Pulse raw row is the private evidence snapshot

**Decision:** Adopt `pulse-raw-evidence/v1`. Each raw item binds its exact URL and retrieval time, stored source payload and extracted evidence, content and identity hashes, language or `und`, publisher/source family, ingest-time jurisdiction attribution and evidence, and captured source-rights posture. Source content and identity fields are immutable and undeletable. Every event-source row must link to one snapshot. Public APIs expose the identity and rights metadata but never the stored publisher payload; public payload redistribution is blocked at capture and requires a separate verified rights decision to change.

**Why:** A URL alone is not an audit trail because pages move and disappear, while copying publisher material into public responses can violate source terms. The private snapshot preserves exactly what the pipeline used, the hash makes later alteration observable, and the captured rights record prevents current permissions from being projected backward. Explicit `und` and legacy methods preserve unknown language and historical attribution instead of manufacturing completeness.

### APR-D114 — Pulse clustering follows event identity, not the ingest country guess

**Decision:** Adopt `pulse-cluster/normalized-global-union-find-v3` with `pulse-event-identity/multilingual-v1` under runtime method `pulse-v2.2-beta`. Every unclustered report enters a global, date-bounded comparison regardless of provisional jurisdiction. Multilingual semantic similarity or canonical-token overlap must pass its declared threshold and an identity guard. The provisional jurisdiction remains evidence but is not a bucket. Classification groups by cluster alone, then subject-country attribution decides the stored event jurisdiction. The public coverage release separates legacy and v3 clusters and remains explicitly descriptive. The API-only experimental numeric policy follows the current runtime method; APR-D109's `pulse-v2.1-beta` identifier is superseded without strengthening the policy's standing.

**Why:** An early country guess was able to split the same event before the stronger subject pass ran, and it excluded unresolved reports altogether. Normalized identity lets reports meet across languages and mistaken early attribution while the anchor guard reduces generic same-day overmerges. The live repair assigned all previously unclustered reports without classifying or publishing them. Source-family independence and held-out clustering accuracy remain separate gates, so the implementation cannot be presented as validated.

### APR-D115 — Pulse corroboration counts evidence groups, not connector rows

**Decision:** Adopt `pulse-source-independence/evidence-family-v1` under runtime method `pulse-v2.3-beta`. Within one event, the corroboration stage joins reports sharing an immutable snapshot, canonical URL, publisher family, declared underlying origin, or near-verbatim account. A specialist source and its news copy form one specialist group. Direct connectors use their known organization family; aggregated news uses the recorded publisher; unresolved aggregated-news publishers collapse within the event. The reviewed regression fixture must retain pairwise precision of at least 0.95 and recall of at least 0.90. Its current perfect result remains internal regression evidence, not representative validation.

**Why:** Connector IDs undercount separate publishers inside GDELT while allowing cross-connector republication to masquerade as corroboration. Grouping the retained evidence addresses both errors without claiming that distinct groups are statistically or editorially independent. The fail-closed publisher rule avoids rewarding missing metadata. Broader held-out evaluation remains a separate gate, so a later failure requires a new detector version rather than relaxed v1 thresholds.

### APR-D116 — Pulse feed status is an observed operational verdict

**Decision:** Adopt `pulse-source-coverage/v1` under runtime method `pulse-v2.4-beta`. A feed is operating only when its declared connector has retained successful-run telemetry, retained evidence, a registered source-input contract, and a rights record. Failed latest retrievals produce a degraded state. Access-gated, placeholder, or unobserved connectors remain inactive even when code or historical declarations name them. The public API, methodology, and admin review dashboard read the same report and expose retrieval outcomes, row yield, latest evidence time, observed language and jurisdiction scope, source rights, and known blind spots. Historical retained source IDs remain a separate runtime field and cannot establish current operation.

**Why:** Connector presence and old staging rows do not show that a source is working now. A shared evidence-based verdict prevents public prose and internal operations from drifting, makes failures visible, and leaves unknown or inactive coverage explicit. This is operational observability, not evidence that retrieval is representative or that an unobserved country-period is stable; PUL-009 and PUL-022 own those later questions.

### APR-D117 — Pulse observation and event absence are separate axes

**Decision:** Adopt `pulse-observability/country-period-v1` under runtime method `pulse-v2.5-beta`. Country-period output records observation as `sufficient_observation`, `low_coverage`, `source_outage`, or `restricted_information_environment`, and separately records event observation as `qualifying_event_observed`, `no_qualifying_event_observed`, or `not_assessable`. The current operational disclosure threshold requires at least two operating feed families and five retained country-period documents. Only sufficient observation can produce the no-qualifying-event statement. Empty periods otherwise remain not assessable. A sourced, versioned context record is required for the restricted-information state; the approximate press-freedom fallback is ineligible. An absent event always withholds the numeric effect, and country-quality inference is prohibited.

**Why:** A null or zero without an observation state invites readers and downstream clients to confuse missing evidence with stability. The two-axis contract preserves an observed event under thin coverage while refusing to turn an empty, poorly observed period into a positive result. The threshold is explicitly operational rather than a retrieval-recall estimate; PUL-022 still owns representative retrieval and outage evaluation, PUL-010 owns the sourced information-environment context, and PUL-035 owns stale internal zero-row cleanup.

### APR-D118 — Information-environment context is disabled until rights and validation close

**Decision:** Adopt `pulse-information-environment-context/v1` and `pulse-information-environment-uncertainty/v1` under runtime method `pulse-v2.6-beta`. Production does not use a static country lookup, impute missing values, or apply an information-environment multiplier. An observed value is valid only with its source, exact upstream release, observation year, retrieval timestamp, content hash, publisher and matched coverage, rights status, and use status. The official RSF World Press Freedom Index 2026 file is registered as a candidate with 180 publisher rows and exact SHA-256 `65ec7bd9b9740e0f51e9b4eea585030b2226c1a96938ec06a4cbbdbd2639aae2`, but country matching and production use remain disabled because redistribution rights and method validation are unresolved. The declared legacy multipliers run only in an explicitly selected sensitivity mode and are not calibrated corrections. Historical unversioned scalars remain private audit state and are not exposed as current country context.

**Why:** An approximate score or midpoint default gives missing evidence a false numerical identity and can make a hand-set discount look empirically justified. Complete provenance and coverage make any future observation auditable; preserving nulls prevents silent imputation; disabling production use respects publisher terms and avoids presenting an unvalidated media-bias adjustment as measurement. PUL-038 still owns immutable per-event storage if a future rights-cleared and validated context is adopted.

### APR-D119 — Pulse decisions are independent append-only judgments

**Decision:** Adopt `pulse-decision-ledger/v1` under runtime method `pulse-v2.7-beta`. Event existence, subject attribution, category labels, severity, calibration, corroboration, and publication are separate typed decisions with their own actor, method, evidence, stage run, and same-axis supersession history. A verifier may affirm, refute, abstain from, or leave unresolved each applicable axis. The current event row is a compatibility projection rather than the history. Generic confidence is prohibited: calibration remains explicitly not calibrated, and corroboration remains a heuristic weight rather than a probability.

**Why:** One confidence field cannot show whether uncertainty comes from event existence, classification, jurisdiction, evidence independence, or publication policy. Independent append-only judgments preserve disagreement and correction without overwriting history, make legacy uncertainty explicit, and create the audit substrate needed for later attribution, negative-evidence, evaluation, and calibration work. The ledger is infrastructure, not evidence that any axis is accurate or validated.

### APR-D120 — Pulse jurisdiction attribution preserves primary and affected roles

**Decision:** Adopt `pulse-jurisdiction-attribution/v2` under runtime method `pulse-v2.8-beta`. One resolved decision names exactly one primary jurisdiction and may name additional materially affected jurisdictions. Every role carries a rationale, headline/description evidence references, and a frozen entity snapshot under content-hashed `pulse-jurisdiction-entities/v1` and `pulse-jurisdiction-aliases/v1`. The model receives human-readable entity context rather than only an internal id. Unknown, supranational, malformed, or primary-less results remain unresolved and cannot auto-publish. Only the primary role enters the current experimental country projection; affected roles remain descriptive. Retained single-country history is stored as an explicit legacy projection without invented modern inputs.

**Why:** A forced single-country label loses real cross-border scope, while treating every mentioned country as a scored subject duplicates an event's interpretation. Versioned human-readable entities reduce id-only prompt errors, role-specific evidence makes corrections auditable, and abstention prevents a provisional ingest guess from masquerading as a supported attribution. Cross-border fixtures prove the contract, not empirical accuracy; later evaluation tasks still govern that claim.

### APR-D121 — Pulse exclusions remain evaluation evidence

**Decision:** Adopt `pulse-candidate-outcome/v1`. Every duplicate, non-event, insufficient-evidence, invalid, refuted, or rejected candidate receives an append-only outcome with candidate identity, reason, actor, method, stage run, time, and evidence. Duplicate outcomes point to the retained canonical item. Decision-derived outcomes materialize in the same database transaction. The evaluation view assigns explicit review strata and a stable sampling key. Historical aggregate duplicate counts remain aggregate because individual attempts cannot be reconstructed.

**Why:** Discarded candidates are required to measure false negatives, false positives, deduplication errors, and abstention behavior. A direct ledger makes them sampleable under one contract and preserves the boundary between known historical evidence and details that were never stored. The strata identify candidates for later coding; PUL-014 and subsequent evaluation tasks decide whether any case is an actual error.

### APR-D122 — Pulse evaluation uses a census plus two probability frames

**Decision:** Adopt `pulse-evaluation-sampling-frame/v1` before gold-label access. Code the complete fixed-period event-candidate census, a stratified system-negative/unresolved sample, and a stratified sovereign-country-day retrieval sample. The two probability frames require 482 valid cases and an initial draw of 536 each, based on a conservative five-percentage-point precision target, planning design effect, and unusable-evidence allowance. Primary-stratum draw fractions determine base weights. When deterministic repair changes a balancing margin, the main analysis calibrates those weights to the frozen population totals and reports unweighted and uncalibrated sensitivity estimates. Geography, time, language, source type, regime, and retained media-evidence environments are balancing margins. Famous historical cases remain regression-only.

**Why:** Published events alone cannot estimate retrieval misses or false negatives, while country-days alone are inefficient for detailed event-axis errors. The three-frame design covers both. Probability weights and design-aware variance prevent deliberate rare-cell coverage from being mistaken for population prevalence. The event census supports exact claims about the frozen benchmark period; any claim beyond it requires a declared generalization model and uncertainty.

### APR-D123 — Pulse absence requires a country-day evidence packet

**Decision:** Adopt `pulse-country-day-evaluation-set/v1` as the unlabeled input for no-event, retrieval-miss, and low-observability coding. Its 536 frozen country-days link to the PUL-014 population, private retained-evidence identities, and three date-bounded search families. The 482 analysis candidates and 54 same-primary-stratum reserves carry no owner, model, or prior-production label. A zero-result query remains retrieval evidence only. Independent coders may later assign `qualifying_event`, `true_negative`, `retrieval_miss`, `insufficient_observation`, or `out_of_scope`. Main estimates must calibrate the primary base weights to the frozen evidence-environment totals after deliberate margin repair.

**Why:** An empty Pulse row can mean no event, a missed event, a source outage, or evidence too thin to decide. Sampling only published events cannot distinguish those cases. Random country-days and retained search traces expose that missing denominator without republishing source text or pretending that search silence proves stability.

### APR-D124 — Independent Pulse labels stay raw, blinded, and non-gold

**Decision:** Adopt `pulse-independent-coding/v1`. Coders receive the same evidence packet and ontology but cannot see production output, owner approvals, model votes, peer submissions, adjudication, or a purported answer key. Packet outcome, observability, event identity, category, direction, severity, and evidence are separate axes; uncertainty uses explicit candidate events and abstention states. Raw submissions lock before comparison, every disagreement remains visible, and adjudication is a separate evidence-bearing decision that may remain unresolved. Agent pilots are instruction diagnostics only and are permanently ineligible for a gold release. Only qualified independent human coding and adjudication may later create gold labels.

**Why:** Agreement with Civica's prior decisions would merely reproduce its assumptions. Blinding and immutable raw labels make disagreement inspectable, while explicit uncertainty prevents forced certainty. The synthetic two-agent pilot can expose defects in instructions and tooling, but same-model agreement cannot establish truth, human reliability, or validity.

### APR-D125 — Independent coding is a separate role-gated system

**Decision:** Adopt `pulse-coding-workspace/v1` as a dedicated research-coding application rather than extending production review. Coder A and coder B have separate random-code sessions and can read only their own assignment. Their raw submissions become database-immutable at lock and remain invisible to each other permanently. A separately assigned adjudicator receives both submissions only after both locks, records an evidence-bearing resolution or unresolved state, and cannot use majority voting. Study administrators receive status while work is active; label-bearing exports require a closed study and terminal treatment of every disagreement. Export identity excludes request-time timestamps and export-log entries, so unchanged state has a stable semantic hash. Agent and synthetic records remain permanently non-gold.

**Why:** Production review, owner access, and shared reviewer sessions cannot prove independent coding. Structural separation makes the blind boundary enforceable in routes, sessions, database triggers, exports, and tests rather than depending on instructions. Stable exports and immutable raw labels preserve disagreement for later reliability analysis, while status-only owner access prevents informal preference from becoming an answer key.

### APR-D126 — Human coding is budgeted from initial assignments, not usable labels

**Decision:** Adopt `pulse-independent-coder-recruitment/v1` as the preparation baseline. Plan for all 1,456 initial units and 2,912 blind assignments because unusable evidence is discovered during coding; do not budget only the 1,348 valid target. The working structure is four coders, two separate adjudicators, and one status-only administrator. Training, qualification, unusable assigned packets, clarification, and adjudication are paid hourly. The base planning estimate is $45,615, pending owner approval and replacement of assumed minutes by a paid 30-packet human timing pilot. No contact may begin before G4 or before PUL-041 materializes the remaining packet releases.

**Why:** Budgeting only retained valid labels hides the cost of discovering unusable evidence and encourages post-label sample erosion. Separate paid roles protect independence, while explicit low/base/high assumptions make the cost revisable without changing the frozen research design after results are visible. The current range is a planning input, not an offer or authorization to spend.

### APR-D127 — Checked packet manifests contain safe crosswalks, while coding evidence stays private

**Decision:** Adopt `pulse-evaluation-packet-manifest/v1` for the event-candidate census and system-negative draw. The checked artifact stores opaque packet keys, internal unit crosswalks, evidence identity/content hashes, safe source/date/language context, selection weights, analysis/reserve status, required search families, and exact codebook/ontology hashes. It excludes publisher title/body/raw payloads and all production, model, review, owner, and answer fields. Private evidence is rehydrated only inside two neutral `setup` workspace studies; jurisdiction remains an independent attribution task, and no participant or assignment exists until recruitment is separately authorized.

**Why:** The research release needs a reproducible bridge from the frozen sampling frame to later human labels without republishing restricted source material or allowing prior system judgments to contaminate coding. A checked safe manifest plus private hash-verified rehydration supplies that bridge. Disabled studies make the prepared packets testable now while preserving the no-contact and no-label boundary.

### APR-D128 — Reviewer criteria precede names and use bounded lane-specific competence

**Decision:** Adopt `civica-reviewer-selection/v1` before verifying or ranking named candidates. Five separate lanes cover governance measurement, political event data, research-data curation, accessibility, and legal/source rights. Each lane has a bounded artifact/question, minimum public evidence, independence/conflict rules, diversity requirements, deliverable, and exclusions. Conflicts resolve through disclosure/management, recusal and independent pairing, or exclusion. Source-project affiliation alone is not disqualifying; nobody may be the sole judge of their own source or method. Accessibility combines knowledgeable conformance evaluation with user perspective. Legal scholarship does not replace professionally qualified counsel for release clearance.

**Why:** Starting with preferred names would let prestige, presumed availability, or anticipated agreement reshape the review. A names-free contract makes task fit and independence auditable, keeps source expertise available without creating a closed validation loop, and separates scholarly criticism from accessibility conformance and legal authority.

### APR-D129 — The first reviewer longlist is a verified core-lane floor, not a contact list

**Decision:** Adopt `civica-reviewer-longlist/v1` with exactly eight publicly evidenced candidates in each core scholarly lane: governance measurement, political event data, and research-data curation/open science. Every record carries current role/activity evidence, method contribution, bounded task fit, provisional conflicts, geographic/method perspective, and a public professional page. At least one outside-US/EU/UK institutional perspective is retained per lane. Direct addresses and availability inference are prohibited. Accessibility and legal/source-rights candidates remain separate professional pools and are not forced into the scholarly eight-person rule.

**Why:** A smaller independently checked core is more useful than treating every plausible name as verified. The artifact preserves enough alternates and methodological disagreement for later ranking while keeping transport failures, unknown availability, and unconfirmed conflicts visible. A public page identifies evidence and a future channel; it is not permission to contact before GOV-016 and owner approval.

### APR-D130 — Pre-contact ranking leaves availability and burden unknown

**Decision:** Adopt `civica-reviewer-ranking/v1` with 90 observable pre-contact points and ten unavailable points. Expertise, exact fit, independence, conflict manageability, and perspective are scored from checked public evidence. Availability and communication burden receive zero for everyone until direct post-GOV-016 evidence exists; zero records missing evidence and is not a negative judgment. Each core lane retains three proposed primaries, three alternates, and two reserves. Owner changes require a rubric-based reason and cannot waive exclusions or manufacture availability.

**Why:** Recent publishing, seniority, a public contact page, or presumed bandwidth does not establish willingness. Scoring those guesses would reward speculation and could distort the shortlist. Keeping the axes visible but unknown allows later evidence to enter without changing the rubric after preferred names emerge.

### APR-D131 — Reviewer asks are bounded before contact and preserve a safe decline

**Decision:** Adopt `civica-reviewer-dossiers/v1` for every proposed primary and alternate. Governance-measurement and data-curation reviews are estimated at 8–12 hours over three weeks; the larger Pulse review is estimated at 12–16 hours over four weeks and cannot be sent before GOV-015 exists. Each ask names one question, four artifacts, one deliverable, conflict/recusal terms, report-preservation and consented-publication terms, and pending outcome-independent honorarium language. Drafts state that a decline needs no explanation and triggers no materials or follow-up.

**Why:** An open-ended request shifts Civica's scoping work onto reviewers and makes time, independence, and compensation impossible to assess. A bounded dossier lets a candidate make an informed choice, prevents implied endorsement, and protects a courteous exit while keeping critical or unresolved findings in the record.

### APR-D132 — The Atlas review packet wraps the frozen G2 release without duplicating restricted inputs

**Decision:** Adopt `civica-atlas-review-packet/2026-07-v1` as a versioned link-and-hash wrapper around the existing G2 release candidate. Its 15-item inventory binds the archive, codebook, schema dictionary, rights/source-input state, checksums, clean-room evidence, coverage/quality, limitations, citation, and correction policy, plus ten bounded review questions. Repository-relative paths, byte counts, and SHA-256 hashes make drift fail closed. The wrapper does not copy restricted publisher payloads or claim review has occurred.

**Why:** Rebuilding a second release bundle would create competing frozen identities and additional rights risk. A hashed wrapper gives data-curation reviewers one complete, independently checkable scope while preserving the G2 archive as the canonical release object.

### APR-D133 — One named human holds current publication authority

**Decision:** Adopt `civica-research-publication-governance/v1`. Fernando Baliño is the current accountable human for data, methodology, editorial copy, corrections, releases, security, source rights, reviewer-independence process, conflicts, and emergency action. Each domain has required evidence and a fail-closed condition. Agents and models may prepare and test work but cannot author, approve, publish, spend, waive conflicts, select or contact reviewers, accept risk, or restore a suspended surface. Future delegation requires a named, scoped, dated appointment. Independent reviewers own their conclusions; original reports remain separate from the author's response.

**Why:** A one-person project should disclose its concentration instead of implying an editorial body that does not exist. Naming the decision-maker makes responsibility inspectable. Frozen gates, records, and independent criticism limit unilateral error, while the charter admits that they do not create internal separation of duties. An unmanageable owner conflict therefore blocks the affected claim until a qualified independent person is formally appointed for that decision.

### APR-D134 — Personal authorship and organizational publishing stay distinct

**Decision:** Adopt `civica-authorship-contributions/v1`. Fernando Baliño is the responsible human author for the current project and frozen research releases, with the status “Independent project; no institutional affiliation claimed,” a public project contact route, nine declared contribution roles, and a dated contribution history linked to Git and plan evidence. No ORCID is recorded because none was supplied and a public search found no reliable match. Civica Atlas remains the organizational publisher for discovery and continuity. Canonical citation and release files must name the human author; organization-only authorship requires a versioned exception and none exists. The 15 generic blog bylines now name Fernando.

**Why:** A project label helps people find and cite the work, but it cannot accept responsibility, disclose a conflict, answer a correction, or consent to authorship. Separating human author from organizational publisher preserves the useful Civica identity while making accountability real. The declared roles describe responsibility without pretending that agents and tools were absent; GOV-004 records that assistance separately.

### APR-D135 — Model assistance is disclosed by role and cannot become peer review

**Decision:** Adopt `civica-ai-use-disclosure/v1` with eight material use classes: code/planning, internal agent audits, Pulse production classification, annotation/coding dry runs, structured extraction and summaries, reader chat, editorial prose, and editorial illustrations. The record names exact production systems where the repository preserves them, leaves incomplete historical session and image-generation metadata unknown, and states the control and limitation for each role. Fernando Baliño remains the responsible human. Models and agents cannot be authors, accountable decision-makers, independent peer reviewers, or gold-label substitutes.

**Why:** A generic “AI-assisted” label hides the difference between a drafting tool, a production classifier, a reader chatbot, an image generator, and an internal audit. Readers need to know which outputs can enter data or public copy, how those outputs are checked, and what remains unevaluated. Exact role-level disclosure also prevents agent agreement from being promoted into academic validation.

### APR-D136 — Frozen release authority preserves identity and appeal

**Decision:** Adopt `civica-release-correction-authority/v1`. Fernando Baliño approves release states, methodology versions, corrections, retractions, supersessions, emergency suppression, and restoration after applicable gates pass. Major, minor, patch, and beta meanings are fixed. Emergency action contains credible misinformation, security/privacy exposure, rights breaches, or unsafe automation while preserving lawful evidence. Corrected frozen bytes receive a new version and DOI with `IsNewVersionOf`/`IsPreviousVersionOf`; a retracted DOI resolves to a tombstone and is never reassigned. Notices span policy, corrections, artifact, DOI, and API surfaces. One evidence-bearing reconsideration is available, with independent adjudication when the original decision-maker has a material conflict.

**Why:** Correction policy without named authority or release identity can still permit silent overwrite. Frozen-object and DOI rules make the historical record durable, while the appeal route gives reporters a defined way to challenge process or present new evidence. Three no-write tabletop incidents prove that material error, methodology failure, and restricted-payload exposure produce distinct containment, version, DOI, notice, and appeal artifacts.

### APR-D137 — Advisory service is bounded and cannot imply endorsement

**Decision:** Adopt `civica-advisory-board-charter/v1`. The board advises on Atlas stewardship, governance measurement, political event data, reproducibility, accessibility, and source rights. It has no publication veto and does not replace Fernando Baliño as accountable decision-maker. Appointments run for 24 months with one possible renewal and approximately 8–16 hours of ordinary annual service. Standing service is unpaid; substantial reviews are separate, optional, and may receive an owner-approved outcome-independent honorarium. Conflicts may be managed, require recusal, or end participation. Names, affiliations, quotations, and review publication require specific consent. Board service validates neither Civica as a whole nor any particular claim, method, release, or later change.

**Why:** A board can improve criticism and accountability only if members know the authority, time, confidentiality, conflict, payment, and publication terms before accepting. Separating ordinary board service from scoped review work prevents an honorary affiliation from becoming implied peer review. The public empty roster also prevents recruitment from being mistaken for an appointed body.

### APR-D138 — Advisory applications use a bounded private recruitment record

**Decision:** Adopt `civica-advisory-application-privacy/v1`. The form accepts private expressions of interest across the charter's five expertise lanes and requires explicit consent to the versioned notice. Fernando Baliño is the current reader. Vercel and Neon are named as infrastructure processors. New application rows do not retain IP addresses; a hashed, expiring rate-limit key and honeypot provide abuse control. The application is deleted within 18 months even if the person is later appointed or accepts separate work; those relationships receive separate records and consent. Applicants may request access, correction, or earlier deletion through the contact route. The automatic acknowledgement is onscreen only, and no reply, appointment, assignment, or response date is promised.

**Why:** Recruitment needs enough information to judge fit without turning an expression of interest into a permanent profile. A short retention period, separate later records, a visible deletion control, and honest response language keep the form useful while limiting personal-data exposure and false expectations.

### APR-D139 — Japan light anchors a restrained, reproducible engraving family

**Decision:** Adopt `civica-engraving-color/v1`. Japan light is the canonical light reference. The approved dark corpus uses the owner-selected strength-60 modulation (saturation ×0.730, hue −6°, brightness ×1.018) rather than the rejected cool split-tone. Exact hashes, light-reference and corpus ranges, tone-contrast floors, 1500×1000 sRGB WebP q88 delivery, and pixel-local line/geometry invariants are machine-validated. France remains a semantic/style regeneration candidate and the already-cool United Kingdom remains a family outlier; neither can pass merely because a broad color metric accepts it.

**Why:** A uniform session-by-session tint created the inconsistency that prompted the work, but the first corrective pilot removed too much of the intended sepia identity. Anchoring the family to approved reference bytes and measurements preserves the owner's calibrated warmth while preventing later sessions from improvising a stronger orange cast or an equally unintended gray-blue look. Separating color compliance from landmark/style fidelity also prevents automated grading from certifying bad art.

### APR-D140 — Every engraving grade produces a tamper-evident sidecar

**Decision:** Adopt `civica-engraving-grade/1.0.0` as the only production grading path for existing engravings. Each preview or final output records input/output SHA-256, absolute paths, mode, exact approved recipe, source/result geometry, metadata policy, and before/after color metrics in an adjacent `.grade.json` sidecar. An exact rerun is a no-write. An existing graded output cannot be used as another input, and a conflicting sidecar requires explicit `--force` after review. Manifest outputs must be unique.

**Why:** The pilot proved that a deterministic transform can still become unsafe if sessions invent paths, overwrite outputs, omit parameters, or grade an already graded file. The sidecar turns each result into a reproducible derivation and supplies the guard needed to prevent cumulative color drift. Preview and final modes use the same color recipe, differing only in WebP quality, so approval is based on the same transform that ships.

### APR-D141 — Missing historical illustration prompts remain unknown

**Decision:** Adopt `civica-editorial-illustration-manifest/v1` as the complete asset ledger for every tracked WebP under `public/engravings`. It records all recoverable entity, route, subject, caption, pair, file, Git-introduction, grading, rights/disclosure, and QA information. Original AI model, tool, prompt, seed, and source-reference sessions were not retained and are marked `unknown-not-retained` with `partial-irrecoverable-generation-session`; Git introduction dates are not represented as generation dates. The deterministic source-logo strip is separately classified and does not claim an AI model or prompt.

**Why:** A fabricated reconstruction would make the provenance record look fuller while making it less trustworthy. The checked manifest closes current asset coverage and gives future work a durable schema, while explicit gaps tell readers and maintainers exactly what cannot be recovered. New and regenerated assets can now enter with complete metadata without rewriting the historical record.

### APR-D142 — Reader engraving paths are WebP-only

**Decision:** Country and territory reader routes no longer fall back to raw PNG generation exports. The country corpus permits the two existing production sizes, 1500×1000 and 1536×1024, because both are exact 3:2 assets; files must remain between 75KB and 750KB. Every ISO3 requires an exact light/dark pair, caption, manifest rows, and accepted dark color-contract state. The United Kingdom's recorded color-family exception is allowed only by its explicit manifest state.

**Why:** A convenience fallback let an unoptimized multi-megabyte generation drop appear publicly before conversion, provenance capture, or QA. Removing it makes the release path match the documented workflow. Accepting the seven real 1536×1024 light assets avoids a meaningless resize while preserving the invariant that matters to layout—3:2 geometry—and the file bound still protects performance.

### APR-D143 — Editorial art is disclosed at the point of display

**Decision:** Every engraved landing-page hero visibly says `Editorial illustration · AI-assisted, non-documentary` and links to `/licensing#imagery`. Country and territory mastheads retain the shorter visible `Editorial engraving` / `AI-assisted illustration` register beside the landmark caption, while the link's accessible name adds `non-documentary editorial art`. Background images remain empty-alt and aria-hidden so the disclosure is announced once. The licensing policy names `civica-editorial-illustration-manifest/v1`, states that complete asset coverage does not restore missing generation-session metadata, and says the art is not source evidence.

**Why:** A global policy link is too remote to prevent a decorative landmark scene from being mistaken for sourced visual evidence. Point-of-display language closes that ambiguity without turning every hero into a legal notice. Decorative image semantics prevent duplicate screen-reader announcements, while the adjacent text supplies the classification and policy path.

### APR-D144 — Semantic figure structure must preserve the masthead grid

**Decision:** Country and territory hero art and its caption share a real `<figure>` parent. The wrapper uses the canonical `display: contents` composition so image and caption remain direct participants in the existing hero grid: content occupies `minmax(0, 1fr)` and the caption occupies the final `auto` row. ParallaxImage resolves its scroll target with the nearest section, not its immediate parent, so the semantic wrapper cannot create a degenerate motion target. The shared header component is now part of Index presentation change control because it can render research-score metadata.

**Why:** The earlier collision fix reserved the right space but left invalid HTML. A normal boxed figure would repair semantics while breaking grid placement and parallax. The contents wrapper keeps the layout invariant and gives the caption its correct structural owner. Protecting the shared header closes a gap in the existing append-only presentation registry.

### APR-D145 — Map previews, activation, and attribution remain separate controls

**Decision:** A country masthead map preview is noninteractive and cannot inject MapLibre controls. One native button overlays the preview and opens the interactive map. OpenStreetMap and Protomaps/OpenFreeMap attribution links sit outside that button with their own accessible names and focus stops. Closing the map returns focus to the activation button; explicit Enter and Space handling preserves keyboard operation in browser and assistive-technology paths.

**Why:** Putting MapLibre attribution links inside a full-tile button created invalid nested interaction and ambiguous focus behavior. Separating the three responsibilities keeps attribution usable without weakening the large activation target or hiding the map's data and provider credits.

### APR-D146 — Pulse events resolve through stable incidents

**Decision:** Adopt `pulse-incident-resolution/v1`. A stable incident owns raw-report assignments and can carry successive event projections without erasing any source, decision, or prior projection. Incoming reports compare with the current batch and recent persisted incidents inside 48 hours. Compatible exact normalized identities may merge automatically. Exact normalized headlines may also merge when resolved country, calendar date, and labels agree. Multilingual semantic matches and the lexical fallback create review candidates only. Blank headlines are quarantined. Confirmed merges select one current projection and trigger new corroboration and dimensional-score runs under an incident-aware algorithm version.

**Why:** Run-local cluster IDs allowed later reports about the same occurrence to become separate scored events. A narrow automatic gate repairs exact duplicates without turning approximate similarity into an irreversible merge. The candidate ledger preserves uncertain matches for review and future error analysis.

### APR-D147 — Pulse classification state is configuration-keyed and bounded

**Decision:** Adopt `pulse-classification-state/v1`. Each cluster and complete
classifier configuration has one current state: `classified`, `none`,
`retryable_failure`, or `terminal_failure`. Every claim and settlement also
writes an append-only attempt phase. Never-attempted work precedes due retries.
Retryable failures receive at most three attempts with bounded backoff;
authentication errors and exhausted retries terminate. A valid `none` outcome
is terminal but is not a failure. Configuration hashes include the actual
models, prompts, method, ontology, publication gate, decoding modes, and retry
policy, while excluding secrets and run-local identity.

**Why:** Inferring pending work from missing events caused terminal outcomes to
be reconsidered and made provider spending, failures, and backlog age
unobservable. Stable configuration identity permits intentional re-evaluation
after a real method change without repeating identical terminal work. Atomic
leases prevent overlapping workers from paying for the same cluster, and the
attempt ledger keeps operational failures available for later error studies.

### APR-D148 — Pulse review deadlines are operational, not validity claims

**Decision:** Adopt `pulse-review-sla/v1`. Catastrophic-negative items are
critical and due within 24 hours; severe-negative and high-positive items are
urgent and due within 72 hours; other review-gated items are due within seven
days. Queue entry creates a database obligation with a frozen deadline.
Escalations and bounded exceptions are append-only. An exception explains a
delay but never restores daily-completeness wording. Pre-contract pending rows
remain unpublished as `legacy_quarantined`, distinct from approval, rejection,
or human review.

**Why:** Severity sorting alone allowed older review work to disappear behind
newer event dates and gave no operational account of delay. Explicit clocks
and a fail-closed monitor make backlog state observable without presenting an
internal response target as evidence that a classification is correct. Legacy
quarantine preserves the old evidence without fabricating decisions.

### APR-D149 — Scalar Pulse v1 is retired, not translated

**Decision:** The abandoned Pulse v1 scalar score, CP ranking, and score embed
are terminally retired. `sort=cp` returns a documented `410 Gone`; dimensional
v2 effects remain named, separate, experimental API values and are never
merged into a replacement scalar. The legacy v1 cron and CLI entry points fail
before database or model access. The two empty scalar-output relations are
dropped only through a migration that aborts if either contains a row. The
separate legacy event ledger remains retained evidence.

**Why:** Mapping multiple experimental dimensions onto one country number
would invent a weighting and comparability decision before PUL-029. Leaving an
empty table and executable writer in place would preserve a silent path back
to a method the public contract already rejects. Fail-closed retirement removes
that ambiguity without deleting the historical event records needed for audit
and later evaluation.

### APR-D150 — Pulse absence clears the projection and preserves the run

**Decision:** Pulse scoring uses a closed 365-day window and evaluates the
union of jurisdictions with eligible events and jurisdictions with an existing
projection. A jurisdiction with no eligible event receives five internal zero
tombstones with empty contributor lists. The country-dimensions API returns
`null` for those rows. Each computation writes an append-only history row and
the current projection with the same run, as-of date, window, value,
contributors, and derivation envelope. History, projection, and successful run
completion share one atomic database batch.

**Why:** Leaving a prior nonzero row in place after its final event ages out
turns yesterday's evidence into a current claim. Deleting the row would remove
the record needed to reproduce the transition. An internal tombstone clears
the current state while the public null preserves the distinction between no
eligible event, low observation, and stability. Immutable per-run outputs make
later method comparisons and exact historical replay possible.

### APR-D169 — Pulse decay retains the longest declared half-life

**Decision:** The active Pulse scorer derives its trailing lookback from the
largest taxonomy half-life (currently 730 days) and records that value on each
current and append-only history row. The former 365-day rows remain immutable
historical outputs. The score algorithm advances to
`pulse-delta/decay-window-v2.5+incident-resolution-v1+output-history-v1+absorption-evidence-v1`;
the outer classifier/runtime version does not change because the classifier,
taxonomy identity, and pipeline method do not change.

Only a current, published, approved or edited event projection can score. A
correction supersedes its prior projection while retaining it; persistence is
not inferred from an earlier event; and a later recurrence must be represented
by a separately accepted event with its own date and incident.

**Why:** A 365-day inclusion window silently truncated the second half of a
declared 730-day decay curve. Retaining both window values preserves exact
interpretation of older output history while a fresh, algorithm-versioned
recompute produces the new current projection. Treating persistence or
recurrence as an inference would turn a bounded event ledger into an
unreviewed state model.

### APR-D151 — Pulse agreement is a stored-evidence derivation

**Decision:** Adopt `pulse-stored-ensemble/v1` under runtime method
`pulse-v2.13-beta`. A supported agreement label requires at least two
provider-distinct classify runs with the same explicit prompt, method,
configuration hash, and configured panel size. Duplicate providers, mixed
versions, legacy evidence, and one-run results derive agreement `none`.
Automatic publication additionally requires the publication gate and a
resolved primary jurisdiction. Human approval remains independent and may
publish an event without changing its ensemble agreement. Unsupported legacy
automatic publications are retained as `legacy_quarantined` projections.

**Why:** A label supplied by a script can make one model call look like an
ensemble result. Deriving the label from retained evidence makes the claim
reproducible and prevents a confidence estimate or subscription-agent run from
becoming a false quorum. Separate human authority preserves valid editorial
decisions without rewriting model evidence.

### APR-D152 — Pulse absorption is separate append-only evidence

**Decision:** Adopt `pulse-event-absorption/v1` under runtime method
`pulse-v2.14-beta`. An event can be marked absorbed only when an exact,
confirmed event-to-observation link joins sequential Index releases with the
same fixed input/display scale and dimension identity, the movement clears the
declared threshold in the event's direction, and the decision carries method,
reason, evidence references, actor, and as-of time. Model-only candidates and
aggregate movement cannot confirm absorption. Decisions are append-only and
scoring reads the latest applicable decision without changing corroboration
confidence. The current same-period release set supports no absorption.

**Why:** Destructively zeroing confidence merges two different claims: whether
an event is corroborated and whether a later Index observation already reflects
it. Separate evidence preserves both histories, prevents later corroboration
from erasing an earlier decision, and makes reruns deterministic. Requiring a
fixed-scale sequential comparison and an explicit event link prevents ordinary
country-level score movement from being attributed to an event by inference.

### APR-D153 — Information context is pinned evidence, not an imputation

**Decision:** Adopt immutable release, jurisdiction-value, and event-pin
contracts under `pulse-v2.15-beta`. The exact official RSF 2026 capture has one
observed-or-explicit-missing row for every supported non-aggregate
jurisdiction. A database trigger copies the value or missing state, release,
source, vintage, retrieval time, content hash, rights/use standing, and
classification lineage when a new event is inserted. Historical events remain
explicitly unrecoverable because no contemporaneous versioned pin existed.
Release, value, and pin rows reject updates and deletes. Restricted country
values remain internal; production weighting and restricted-information
observability are disabled pending separate rights and validation gates.

**Why:** A mutable country scalar cannot show which publisher release a model
saw, and a default midpoint converts absent evidence into a fabricated
observation. Complete missingness rows close the supported universe without
imputation. Classification-time pins prevent later dataset or corroboration
runs from rewriting history. Keeping the data inactive preserves the
distinction between auditable context, a sensitivity assumption, and a
validated correction for reporting asymmetry.

### APR-D154 — Pulse validation has three non-substitutable lanes

**Decision:** Adopt `pulse-validation-protocol/v1` as a locked but not-started
protocol. The ten named historical shocks are regression fixtures with no
inferential role. Retrospective validity uses the frozen event-candidate,
system-negative, and country-day frames and counts end-to-end failures. A
separate 90-day prospective window freezes the entire current production
pipeline before independent human labels are opened. Semantic method changes
end that window and require a new version. Results must be reported even when
underpowered, inconclusive, or adverse.

**Why:** Famous cases can expose software regressions but cannot estimate
retrieval failures, false positives, or population accuracy. Retrospective
sampling covers retained history; a future, label-blind window tests evidence
that was unavailable when the method was locked. Keeping these purposes
separate prevents a successful smoke test or high model agreement from being
presented as external validity.

### APR-D155 — Atlas surfaces have one machine-readable ownership matrix

**Decision:** Adopt `civica-atlas-surface-data-matrix/v1` for every public
data-bearing Atlas route and every module in the unified country reader. Each
row binds the renderer to its query/loader, storage and fields, provenance,
coverage, seven data/UI states, tests or a named test gap, owner, and exact
relation to the frozen export. A route may display data that remains excluded
from bulk release; redistribution follows row/source rights, never UI presence.

**Why:** Route code alone cannot answer which table supplies a value, who owns
its failure state, or whether the same data belongs in a frozen package. A
checked matrix makes those boundaries reviewable and gives later coverage and
state-repair tasks a stable inventory instead of another ad hoc audit.

### APR-D156 — Atlas domain minimums disclose rather than erase weak coverage

**Decision:** Expand `atlas-domain-coverage/v1` to 14 closed domains and apply
one auditable operational floor: warn below 80 percent jurisdiction coverage,
below 80 percent completeness for any measured field, after 180 days without a
successful run, or when a domain/source run time is unknown. Every row derives
a minimums standing and the public behavior
`publish_with_coverage_status_and_known_gaps`. Below-threshold records may
remain available subject to rights, but the domain cannot be called complete.

**Why:** Removing sparse domains would make the report look healthier while
concealing the exact gaps readers need to judge. A shared floor makes drift
visible across very different datasets without pretending the threshold is a
scientific validity result. Export rights and experimental-product gates remain
separate decisions.

### APR-D157 — Longitudinal history stays publisher-native and rights-filtered

**Decision:** Make the five retained publisher series a first-class country and
comparison surface without combining them into a Civica score. Charts and
downloads preserve native units, observed years, explicit absence states,
source freshness, captured release, artifact, transformation, and method
lineage. Missing years never imply zero or no change. Public downloads are
filtered per source through the rights manifest; a visible chart does not imply
redistribution permission. The present history is identified as a current
captured release's historical series, not historical as-published vintages.

**Why:** Native longitudinal evidence is useful even when an original composite
has not earned publication. Keeping series separate avoids manufacturing a new
construct, while visible gaps and lineage let readers judge comparability.
Rights filtering preserves the distinction between reading a value on Civica
and receiving a reusable bulk copy of it.

### APR-D158 — Source agreement is a claim-family property

**Decision:** Present fact evidence as single-source, within-tolerance
agreement, resolver-selected disagreement, or unavailable. Count distinct
verified producing families rather than database source IDs; republishers share
their upstream family, projections do not corroborate measurements, and
compilation or unknown lineage cannot establish independence. Show the selected
row, alternatives, vintages, and complete deterministic decision trace together.

**Why:** Several branded source rows can carry the same underlying observation.
Treating them as independent would overstate evidence. A reader also needs to
distinguish genuine agreement from a rule-based selection among different
values, while a single-source fact should remain useful without acquiring a
false reconciliation claim.

### APR-D160 — Reference identity and analytical scope are separate

**Decision:** The full closed `jurisdiction-status/v1` catalog drives identity
discovery: directory, search, Compare selection, sitemap, profile routes, and
general country APIs. Research totals and map layers may retain a narrower
sovereign or map-eligible universe only when the scope is stated. Every public
identity carries its record-specific label, neutral note, review date,
countability rule, administering relationship, and source links. A route or
ISO code never manufactures sovereignty; schema.org `Country` is reserved for
the closed sovereign-state class and other sourced identities use `Place`.

**Why:** Hiding territories and disputed or associated identities makes the
reference atlas incomplete, while silently mixing them into sovereign-state
denominators changes research meaning. Separate contracts let readers find
every profile without turning catalog inclusion into a political claim.

### APR-D161 — Election storage, qualification, and display are separate

**Decision:** Preserve the 915-row election baseline and qualify each row through
`election-corpus-audit/v1`. A date is source-dated, imprecise, or term-derived;
it does not by itself prove that an event is scheduled or completed. Event
identity and chamber-contest identity remain separate. Turnout and results fail
closed without field-specific statement evidence. Publisher jurisdiction
assignment must match Wikidata P17 or the IPU election/chamber country code;
missing and mismatched identity evidence fail closed. The public calendar
consolidates unnamed chamber-derived projections by jurisdiction and election
type, while detailed surfaces may retain separate named chamber contests.
Limited-recognition records remain outside sovereign totals, and pending source
rights remain outside public bulk export.

**Why:** Deleting weak rows would conceal the audit trail, while publishing every
stored row would turn estimates, collisions, imprecise dates, and unsupported
fields into apparent facts. A checked qualification layer keeps the evidence
available for repair and gives readers a narrower, reproducible corpus.

### APR-D162 — Brand preference follows evidence and clearance

**Decision:** Adopt `brand-name-decision-criteria/v1` before assessing the
current name or any replacement. The rubric applies one scoring scale and
evidence standard to legal/confusion risk, domain and handle availability,
pronunciation/searchability, mission fit, geographic and cultural neutrality,
distinctiveness, migration cost, evidence quality, and owner preference.
Owner preference is capped at five percent and cannot clear a veto, replace
evidence, or supply the evidence-based advantage required for a rename.
Unknown, stale, scope-incomplete, or professionally uncleared evidence records
no decision.

**Why:** Naming can carry legal, continuity, international-meaning, and reader-
confusion consequences that personal taste does not measure. Precommitting the
criteria prevents a disliked comparison, a convenient available domain, or an
unsupported impression from deciding the outcome after candidates are seen.
The contract does not assess or clear Civica Atlas or any alternative; BRD-001
through BRD-003 remain the evidence and professional-review gates.

### APR-D163 — Frozen Pulse packets validate from retained inputs

**Decision:** Treat the checked Pulse evaluation packet manifest and its new
`pulse-evaluation-packet-frozen-inputs/v1` artifact as one immutable release.
Normal build validation reconstructs the manifest only from those retained,
rights-safe inputs and the frozen population reference; it never queries the
mutable production candidate pool. `--write` verifies the existing release but
does not refresh it. Current production differences are measured by a separate
read-only live audit and cannot change packet membership, strata, weights, or
hashes.

**Why:** A preregistered evaluation sample must not change merely because later
classification work updates rows whose retrieval times predate the cutoff. The
retained inputs make the historical calculation reproducible without Neon,
while the separate live audit keeps real operational drift visible. A mismatch
in the disabled private coding workspace remains a fail-closed repair task
(PUL-043), not permission to reseed or weaken the checked release.

### APR-D164 — Admin identity and expiry live inside the signed session

**Decision:** Use `civica-admin-session/v1` for every admin session. Its HMAC-
protected payload carries the server-configured reviewer identity, issued-at,
expiry, and a random session ID; every request verifies the exact payload,
signature, current configured identity, lifetime, and server time. Legacy
unsigned reviewer state is cleared and never trusted. Password login consumes
a durable cross-instance attempt budget before body parsing or password work,
and this admin-only path denies access when the shared store is unavailable.

**Why:** Cookie `Max-Age` is a browser instruction, not server-side expiry, and
an unsigned cookie cannot establish an audit actor. A per-instance fallback
also cannot preserve one login-attempt budget across serverless instances.
Failing closed is appropriate at this authentication boundary while the shared
limiter's historical memory fallback remains unchanged for other callers.

### APR-D165 — CI validates immutable evidence without production credentials

**Decision:** Use one fork-safe Node 22 `verify` job for pull requests and
`main`. It contains no repository secrets or database URL and executes the same
hash-bound build core as production. A normal build validates immutable,
checked evidence for historical release contracts; comparison with mutable
production state is an explicit read-only `:live` audit. Routes that need Neon
at render time use documented Next.js request boundaries rather than fake build
credentials or weakened validation. Requiring the job in GitHub repository
settings remains an owner/platform operation.

**Why:** Forked pull requests cannot safely receive production credentials,
while a public project still needs deterministic evidence that release and
method contracts have not drifted. Separating immutable reproduction from live
observation keeps both claims honest. Sharing one production build body avoids
a weaker CI-only product, and explicit external enforcement avoids pretending
local source code can configure branch protection.

### APR-D166 — Cron recovery is leased, fenced, and explicitly at-least-once

**Decision:** Put every `/api/cron/**` route behind one `withCronJob()`
boundary. Authenticate before database access; identify scheduled work by its
registered UTC slot and manual work by a durable hashed `Idempotency-Key`;
serialize all invocations of one job with a database-time lease; retain every
attempt; fence expired workers; and permit at most three attempts for one
logical delivery. Record the handler's real terminal HTTP outcome before
returning success. Aggregate multi-stage freshness and advance it only after
all required stages succeed. Keep the existing DAT-012 convergent-writer
contract as the recovery backstop rather than claiming exactly-once execution.

**Why:** Vercel documents best-effort delivery, possible duplicate or
overlapping invocations, and no automatic failure retry. A durable application
boundary makes known duplicates and concurrency safe across serverless
instances, while database clock and fencing prevent a timed-out worker from
closing newer work. No ledger can atomically cover every upstream call or
business write separated from final bookkeeping, so honest at-least-once
recovery plus idempotent reconciliation is stronger and more accurate than an
unsupported exactly-once claim.

### APR-D167 — Production rate limits are shared, opaque, and fail closed

**Decision:** Adopt `rate-limit-policy/v1` as the closed disposition for every
registered route-method. Exact public, paid, credential, form, export, and
unauthenticated-mutation budgets use one database-time PostgreSQL fixed-window
statement across instances. Canonical client identity comes only from singular
deployment-trusted headers, is scoped and HMAC-SHA-256 signed with an
independent production secret, and is never stored raw. Counter exhaustion is
a stable `429`; missing identity configuration or shared-store failure is a
noncacheable `503`, never a process-local allowance. Deterministically remove
expired legacy rows before every increment. Use the verified all-path Vercel
rule as broad regional flood control for static downloads and the retired
embed, and keep exact-origin sign-out available under that platform layer so an
application-counter outage cannot trap a session cookie. This supersedes only
APR-D164's temporary statement that non-admin callers retained a memory
fallback.

**Why:** Serverless instances do not share memory, client-controlled proxy
chains are not trustworthy identity, and raw network addresses are unnecessary
counter data. One atomic shared boundary makes the declared budget enforceable
under concurrency, while distinct limited/unavailable responses avoid both
silent overuse and misleading availability. The platform rule adds useful
outer protection without pretending a regional WAF counter supplies exact
application quotas.

### APR-D168 — Route data crosses closed, versioned trust boundaries

**Decision:** Adopt `route-io-policy/v1` as the exact request, response, error,
and active-content contract for every registered route-method. Read request
bodies through byte-capped JSON or form parsers and strict schemas; reject
unknown or duplicate query/path input through named contracts before database
or expensive work. Project sensitive and research exports through closed
versioned output shapes instead of whole-row selection or response spreading.
Return only fixed, noncacheable problem families for unknown failures. Treat
stored constitution markup as untrusted until it passes the server-only
`constitution-html/v1` allowlist. Treat provider article URLs as public-network
inputs: validate and pin public DNS addresses, revalidate bounded manual
redirects, and cap the decoded body before allocation. Neutralize spreadsheet
formula prefixes in every CSV export while retaining genuine numeric values.

**Why:** TypeScript types and database schemas do not constrain hostile bytes,
future table columns, stored HTML, provider redirects, or exception text at
runtime. Closed boundaries make those trust transitions reviewable and turn a
new route, field, parser bypass, HTML sink, or response spread into a failing
build instead of a silent expansion of the public contract.

### APR-D169 — Public source visibility grants no general code-reuse permission

**Decision:** Adopt a root `LICENSE` and `NOTICE` that record Civica's current
source-code posture as non-open and all rights reserved. Fernando Baliño is
identified for his original contributions; other contributors retain rights in
their respective work unless separately assigned. Public repository access
does not grant permission to copy, modify, redistribute, sublicense, sell, or
build derivative services beyond hosting-platform terms or applicable law.
Third-party packages, data, fonts, assets, trademarks, file-level notices, and
generated material remain separately governed. `CITATION.cff` deliberately
omits an SPDX `license` field because one identifier would misstate the mixed
scope. No claim is made that every AI-assisted or generated output is
independently copyrightable.

**Why:** The previous absence of a root file accurately denied an open-source
grant but forced readers to infer the operational posture. An explicit
non-open notice makes permissions and exclusions legible without inventing
ownership over other contributors or upstream materials. It is compatible with
the current direct dependency inventory because Civica does not relicense
packages and preserves their package/file terms, including Mapbox product terms
and MPL file-level obligations. Professional review remains queued for
contributor ownership, generated-material treatment, and any future reuse
license; this decision is an accurate interim posture, not legal clearance.

### APR-D170 — Privacy claims follow a closed current-behavior inventory

**Decision:** Adopt `civica-privacy-data-handling/v1` as the canonical inventory
for browser preferences, voluntary submissions, Ask Civica, remote reader
resources, hosting logs, content-free telemetry, HMAC rate limits, owner-admin
security evidence, reviewer workflows, and scrubbed error monitoring. Public
notice rows render from that registry. New contact and advisory submissions do
not retain raw IP addresses; authenticated deletion exists for both submission
types. A guarded maintenance command reports aggregate legacy-IP counts by
default and may mutate production only with explicit owner authority and two
confirmation flags. Provider-controlled retention and currently unbounded
internal retention are disclosed as such rather than converted into invented
guarantees.

**Why:** Privacy alignment is a behavior contract, not a prose-only legal
exercise. One typed inventory makes data, purpose, destination, access,
retention, deletion, safeguards, providers, and source paths testable together.
Removing unnecessary raw identifiers prevents future accumulation, while the
separate production authorization preserves control over legacy data. Account
settings and legal sufficiency still require owner and professional review;
the repository can prepare and enforce the facts but cannot fabricate those
external outcomes.

### APR-D171 — Editorial imagery fails closed on rights and provenance

**Decision:** Adopt `civica-editorial-illustration-rights/v1` for every
AI-assisted, generated, edited, or photographic-treatment image released by
Civica. Human selection, arrangement, captions, edits, and release decisions
are distinguished from provider technology, upstream references, landmarks,
marks, likenesses, and machine-generated elements Civica may not own. Every
new or materially replaced asset must retain provider terms, generation and
reference records, transformations, five-domain subject screening, exact file
identity, review, release, and correction history before release. Historical
unknowns remain unknown. The manifest and frozen releases preserve superseded
or withdrawn history. Civica authorizes site display but grants no separate
third-party reuse license; complaints use BRD-015's evidence-preserving
containment and decision process.

**Why:** A visible AI-assisted disclosure and complete file inventory do not
answer whether a reference was authorized, a modern building can be depicted
in a launch jurisdiction, a logo or likeness implies endorsement, or the human
contribution is protectable. A forward-only fail-closed record prevents new
provenance debt without inventing historical facts. Professional review still
decides the legal sufficiency of the historical corpus, provider terms,
screening rules, and public rights language; the repository can enforce the
questions and evidence but cannot supply that legal judgment.

### APR-D172 — Analytics is consent-gated, and consent is not itself a tracker

**Decision:** Adopt `civica-analytics-consent/v1` as the single decision
contract for reader analytics, and register `product-analytics` as a public
flow in `civica-privacy-data-handling/v1`. PostHog is the only third-party
analytics on the site and is loaded by exactly one component, only on an
explicit `granted` decision. An undecided or declining reader downloads no
analytics bundle, opens no connection to the provider, and receives no
identifier, so declining is that reader's existing state rather than a
suppression of collection that already happened. The decision is stored in the
reader's own `localStorage`, never a cookie. Anything unreadable, unversioned,
or written under a superseded contract version resolves to `pending` and
re-asks. Autocapture, session recording, heatmaps, surveys, and feature-flag
requests are disabled, no person profile is created, and a browser Do Not Track
signal suppresses capture even after consent. Withdrawal at
`/privacy#analytics` opts out, discards the identifier, and purges provider
storage. Absent `NEXT_PUBLIC_POSTHOG_KEY`, neither analytics nor its banner
exists for that deployment. The provider bundle is loaded from PostHog's
published browser build rather than an npm dependency.

**Amendment (2026-08-23) — internal-traffic exclusion.** `?internal` on any
Civica URL marks that browser permanently: analytics never loads, the banner
never appears, and anything already running stops and discards its identifier.
`?internal=off` reverses it, the parameter is stripped from the address bar so a
shared link cannot re-apply it, and the current state plus a one-click undo live
at `/privacy#analytics`. The mark is suppression-only by construction — it can
stop analytics but never start it — so it is not a second consent path, and an
existing consent decision is preserved rather than destroyed. Because
`localStorage` is per-origin, non-production origins (localhost and
`*.vercel.app` deployment URLs) are excluded by default; an explicit
`?internal=off` overrides that per origin so the banner and full consent flow
stay testable in development. An unrecognized parameter value changes nothing
rather than being guessed at. The privacy validator fails closed if either the
loader gate or the banner gate is removed.

**Why:** A consent banner that fires the tracker before the reader answers, or
that records the refusal in a cookie, contradicts the thing it claims to
protect; gating the load itself is the only version of the promise that is
checkable. Ordering is load-bearing and was wrong in the first implementation:
`reset()` clears PostHog's persisted opt-out flag, so calling it after
`opt_out_capturing()` silently re-enabled capture — the fixed order is verified
in-browser and asserted in the validator. The public claim that Civica runs no
analytics was true and is now retired rather than quietly left standing; the
privacy page, terms, inventory, and validator move together so the disclosure
cannot drift from the configuration. The bundle is not an npm dependency
because several frozen release artifacts pin `package-lock.json`, and adding a
runtime dependency would change the hash of published, immutable research
packages — analytics must not perturb a provenance artifact. The cost is that
the bundle version is provider-controlled rather than lockfile-pinned.

### APR-D173 — CIA cabinet rosters are undated listings; prelaunch repairs may skip a public correction record

**Decision:** Rows imported from the CIA World Leaders directory are undated
listings, identified by office and person. The page's "Last Updated" date is
never a term start or end date; it is stored once per country as a sourced
`cabinet_roster_last_updated` statement on the executive body, and the
Government and Leaders sections credit it to CIA World Leaders. Each import
makes a listed title's current holders exactly the people the latest roster
lists, including every holder of a multi-seat title. A title absent from the
latest roster retires automatically: it releases its list position and its
holders become former holders, and a new title becomes a new position rather
than an identity conflict. Nothing is inferred about which older roster
listed whom.

Separately, by the owner's decision of 2026-09-29, a data repair made while
Civica is prelaunch may run without a public `correction_log` record. Scope:
this waiver covers repairs of stored data that the owner explicitly approves
while Civica has no public users (APR-D018 to APR-D020); the first use is the
DAT-037 cabinet-term repair, applied with
`--public-correction=waived-prelaunch`. The approval is still recorded in the
task evidence, the repair still runs through its registered, rehearsed,
guarded tool, and every changed row's before-state is still retained by the
DAT-016 evidence history. The waiver does not cover frozen or published
releases, citable artifacts, reader-submitted reports, or any repair after
launch; the repair tool keeps the correction-record path
(`--correction-log-id`) for those cases. This is an owner exception to the
public policy page, which says material actions are recorded on the public
corrections log (`content/policies.md#corrections`); that page does not yet
state the prelaunch exception, and changing its wording is a separate public
claims change.

**Why:** The directory publishes titles and holders with one page-level
date and no appointment dates. Using that date as term identity stored
unchanged ministers again on every page update, kept only one holder of a
shared title, never retired dropped titles, and let a stale list position
block new titles (DAT-037). A public correction notice exists to tell readers
what changed in something they may have relied on; before launch there are no
such readers, and a notice would be change-history theater. An honest record
of the repair stays in the evidence and the audit history, so the waiver
removes the notice, not the trace. Durable evidence:
`plan/evidence/DAT-037/`, including `OWNER-APPROVAL-2026-09-29.md`.

### APR-D174 — A number beside a publisher's name is that publisher's figure or visibly Civica's

**Decision:** Under `publisher-attribution/v1` (owner decisions of
2026-09-29), a number shown beside a publisher's name, source label, or
`SourceDot` must equal that publisher's own figure at the printed precision or
carry the `ValueOriginNote` "Civica calculation" marker with its registered
explanation. A category Civica produces by applying the publisher's own
published rule to captured publisher figures prints no number and carries its
rule note. The country Rankings table therefore shows the Freedom House status
with its Freedom in the World edition and no number, and no Civica V-Dem rank.
Every such surface, every file that renders a `SourceDot` or `FactValueDot`,
and every reader of a Civica-derived field is registered in
`src/lib/provenance/publisher-attribution-registry.ts`; known gaps are
exceptions tied to an open follow-up, and new exceptions or reader allowances
need an approving decision or task and a deliberate baseline update.
`npm run validate:publisher-attribution` runs inside `validate:claims-docs`;
`npm run validate:publisher-attribution:live` compares displayed values with
Civica's independent retained copies of the publisher figures in a read-only
transaction.

**Why:** The Rankings table printed Civica's fixed-bound rescale of Freedom
House's political rights and civil liberties ratings, ((14 − sum) ÷ 12) × 100,
as Freedom House's own score: 41 of 190 countries read "Free (100/100)",
while Freedom House's own Total Score for the same edition reaches 100 for
one country (Finland; Uruguay's is 96). The V-Dem row printed a Civica rank among the
release's rows as a global rank, beside a banner saying Civica does not rank
the country. No validator compared a displayed number with the publisher's own
figure. The check fails on the former row and on unregistered readers, but it
cannot see new arithmetic in a file that reads no registered field, so the
rule is also a review rule. Durable evidence: `plan/evidence/CLM-020/`.

### APR-D175 — Election-corpus integrity binds source identity and license, not sync time

**Decision:** The election-corpus integrity fingerprint binds every baseline
election row's complete content plus the identity and license of each
election-referenced registered source. It does not bind a source's
`last_sync_at`, and the checked election audit keeps no copy of it. Current
source freshness stays published through the domain-coverage report.
`validate:election-corpus-audit` recomputes the checked fingerprint from the
checked rows and source identities.

**Why:** `sources.last_sync_at` is one row per publisher, advanced by any
pipeline that commits rows from that publisher. Pulse's daily news ingest
stamps `ipu_parline` when it stores IPU election items, and the DAT-036
Wikidata refresh stamped `wikidata`; neither touched an election. Binding
that column made `audit:source-coverage:live` and `audit:election-corpus:live`
fail after routine work while all 915 election rows were unchanged, and
regenerating the audit would only have bound the next timestamp. Qualification
reads each statement's own retrieval time, so the sync time added no
protection. A license change still fails the check. Durable evidence:
`plan/evidence/DAT-038/`.

### APR-D176 — GDELT is retrieved from the owner-Mac runner, not Vercel

**Decision:** On 2026-09-29 Fernando chose to move GDELT retrieval to the
owner-Mac daily runner. The scheduled Vercel ingest skips every connector in
`PULSE_MAC_RETRIEVED_CONNECTORS` (currently only `gdelt`) and keeps running the
others. The runner retrieves GDELT with `pulse:v2:ingest -- --connectors=gdelt`
through the same connector, atomic writer, and freshness path, before local
clustering, and records the run in the production pipeline ledger. The Pulse
method, connector set, query, and source basket are unchanged; only where the
request is made moves.

**Why:** GDELT failed in 96 scheduled ingest runs from 17 August to
29 September on a 10-second connection timeout from Vercel, which made every
run partial, while it accepts connections from the Mac (a zero-write dry run
there retrieved 250 articles). The Mac already runs Pulse clustering and
classification, so GDELT now depends on the same machine being awake; a
missed day stays visible in the run ledger and the public source-coverage
state rather than being backfilled. Durable evidence: `plan/evidence/PUL-044/`.

### APR-D177 — Public pages are cached for a day and refreshed after the daily imports

**Decision:** Owner decision of 2026-09-29, superseding the PLT-014 page rule
that every database-backed page render per request. Every database-backed
public page declares `revalidate = 86400` and is served from the page cache.
The daily `operations.refresh-pages` job (10:00 UTC, after the bills,
factbook, and Pulse jobs) invalidates every page and re-renders the cacheable
sitemap URLs. A page stays request-live only when it is listed in
`LIVE_PAGE_ROUTES` (`src/lib/platform/cache-consistency.ts`): admin and
coding workspaces behind a signed session, and pages that read per-request
input such as the query string. API route handlers are unchanged and remain
`no-store`. Request telemetry is recorded only for request-live API routes,
and the health monitor runs once a day. `npm run validate:cache-consistency`
enforces the page rule, the allowlist, and static params under dynamic
segments.

**Why:** The production database scales to zero after five idle minutes, but
it was awake every hour of every day: crawlers rendered pages from the
database several times a minute, the proxy wrote a telemetry row for a 5%
sample of all requests, and the health monitor ran every 15 minutes. Real
readers are a few dozen a day. Serving pages from a cache refreshed after the
day's imports keeps each page at most one day older than the database, which
is within the correction policy's timelines, and confines database work to a
few scheduled windows. Accepted consequences: a correction or manual import
reaches readers at the next daily refresh unless that job is run by hand; a
render that fails outright keeps the last good page, while a page that
catches a database error and renders a degraded state can cache that state
until the next refresh; and a database outage is reported by the owner
monitor at its next daily run. Durable evidence: `plan/evidence/PLT-033/`.

### APR-D178 — Pages are rebuilt every other day at 04:00 Uruguay time, not per visit

**Decision:** Owner decision of 2026-10-12, amending APR-D177. Every cached
public page is rebuilt by `operations.refresh-pages` every other day at 07:00
UTC (04:00 in Uruguay, schedule `0 7 */2 * *`). Readers and crawlers are
always served the cached copy. Each page declares `revalidate = 259200`
(72 hours) only as a backstop if the job stops running; it must stay longer
than the 48-hour cadence. If the job stops for 72 hours, the next visit
rebuilds a page; that is the only per-visit rebuild, and it is deliberate.
The job runs at 07:00 UTC, after every nightly import (the quarterly
Wikidata sync at 06:00 and the 06:30 cache refresh), so a rebuild never
mixes old and partly imported data. Returning a public page to `revalidate = 0`, or
shortening the window so visits trigger rebuilds, requires a new owner
decision.

**Why:** After APR-D177 shipped, Vercel compute fell close to zero but
cache-write charges rose to about $0.45–0.78 a day, because roughly 830
heavy pages (1–2 MB of HTML plus 0.6–1.1 MB of page data each) were
rewritten into the cache once a day. Halving the rebuild frequency halves
that charge. The owner has stated this rule repeatedly; it is recorded here
and in `AGENTS.md` so later work does not reverse it. Accepted consequence:
a correction, a manual import, or data from jobs that finish after 07:00 UTC
(Pulse) reaches readers at the next rebuild, up
to two days later, unless the job is run by hand.

### APR-D179 — Cached pages are rebuilt nightly, and only when their data changed

**Decision:** Owner decision of 2026-10-12, amending APR-D178. A cached page
is rebuilt only when the data it renders actually changed. Every night at
07:00 UTC (04:00 in Uruguay, schedule `0 7 * * *`), after the nightly
imports, `operations.refresh-pages` computes a content fingerprint per
country over exactly the rows its layout and three tabs render, and a global
fingerprint over inputs every country page reads (country list, source
metadata without sync times, Index and Conditions releases including their rows). Fingerprints hash row content, never
`updated_at`-style bookkeeping, because many tables lack reliable timestamps
and some writers bump them on no-op upserts. Only a country whose
fingerprint differs from the one stored at its last successful rebuild has
its three tabs invalidated (by literal path) and warmed; a global change
rebuilds every country. The roughly 70 non-country pages (home, rankings,
leaders, organizations, methodology, the sitemap, and the rest) are rebuilt
every night without a fingerprint: they read many tables across the site,
and a missed dependency would leave a page stale until the 30-day backstop.
They are under a tenth of the cached URLs, so rebuilding them nightly costs
little. A country's new fingerprint is stored in `page_cache_fingerprints`
only after its pages all re-rendered and verified, so a failure is retried
the next night. `?force=<slug>` or `?force=all` rebuilds on demand.

Two consequences are part of the decision:

- Country pages show, per source, the date Civica last recorded that
  country's own rows from it (for example, the latest retrieval of its World
  Bank facts), not the source-wide `sources.last_sync_at`. A source-wide time
  changes nightly for every country and would force every page to be rebuilt.
  The date remains a Civica retrieval clock, separate from the publisher
  vintage (APR-D058).
- The per-page `revalidate` backstop becomes 30 days (`2592000`). Unchanged
  pages are deliberately not rebuilt by the job, so the former 72-hour
  backstop would let crawler visits rebuild them, which the owner's rule
  forbids. If the job stops, `operations.pipeline-alerts` reports it the same
  morning; the backstop only guarantees a dead job cannot freeze pages
  forever.

**Why:** Each rebuild rewrites heavy pages (1–2 MB of HTML plus page data)
into Vercel's page cache, billed per 8 KB written, which became the main
Vercel cost after APR-D177/D178. Most countries' data does not change on a
given night, so rewriting them is pure cost. Accepted consequence: data that
lands after 07:00 UTC (Pulse) reaches pages the next night unless the job is
forced by hand.

**Implementation amendment, 2026-12-25 (the owner rule is unchanged; proposed
with this change and awaiting owner sign-off):**

- A country now has five cached pages: the three tabs, `/governance-evidence/<slug>`,
  and `/constitution/<slug>`. The first four share one fingerprint. The
  Constitution Explorer page has its own, over that country's constitution rows
  and the list of countries it offers for comparison, so a new bill does not
  rewrite a 1-2 MB constitution page and an edited constitution does not
  rebuild every country.
- Pages are regenerated in place instead of being invalidated and then warmed.
  Next.js 16.5.1 applies `revalidatePath()` only after a route handler returns.
  In a local production server the job's own requests were therefore answered
  with the old copies, and each invalidated page was then rebuilt by its next
  visitor, which the rule forbids. In-place regeneration was verified on the
  same local server; confirm it on Vercel with one forced country. A page
  that fails, or that a full rebuild (about 1,220 pages) does not reach inside
  one run, now keeps its cached copy and is rebuilt the next night.

### APR-D180 — Fact source panels load their detail when opened

**Decision:** A reconciled value on a country page ships only a compact source
reference (jurisdiction, fact key, canonical source, disputed flag). The panel
detail behind its dot (evidence relationship, full resolver trace, every
alternate, projected and rejected row) is built on the server by
`src/lib/factbook/reconcile/fact-panel-model.ts` and fetched from
`GET /api/facts/:jurisdictionId/:factKey/panel` when a reader opens the panel.
The route is request-live (`no-store`, shared `public-dynamic-read` budget),
validated against the strict `zFactSourcePanel` contract, and not part of the
documented public `/api/v1` surface. The dot keeps its accessible source name;
the panel shows a loading state and an explicit retry on failure. The compact
reference also carries the canonical row id and retrieval time the page
rendered; if the live panel describes a different row or retrieval, it says the
record changed after the page was generated rather than silently attributing a
different value to the one beside the dot.

**Why:** The detail was about 74 KB of client-component props on every country
Factbook page, written to the page cache on every rebuild (billed per 8 KB)
for a panel most readers never open. Hover fetches wait 250 ms and abort on
close so sweeping the pointer does not spend the reader request budget.

### APR-D181 — The Swiss design direction replaces the almanac look

**Decision (owner, 2026-12-25):** Civica is set in the Swiss tradition: one
grotesque (Civica Grotesk, derived from Overused Grotesk under the SIL Open
Font License), a neutral near-white or near-black page, ink, hairlines, a
1440px grid, square corners, and no shadows. `DESIGN.md` is rewritten to match.

It replaces these rules, which no longer hold: Newsreader and Archivo with
their 120% and 106% calibration and the 120% leading scale; the ivory, navy,
and terracotta palette; fully rounded controls and chips; tinted chips and
banners; the full-bleed page hero with artwork behind the words and its
centred variant on `/country`; labels above titles, uppercase labels, and
numbered section marks; engraved country mastheads as backdrops; the four page
widths of 760, 960, 1200, and 1280px; and entrance motion on text.

**Kept without change:** provenance on every value (`SourceDot`,
`ValueOriginNote`, the publisher-attribution registry), the resolver and its
trace, the disclosure of AI-assisted art and its link to `/licensing#imagery`,
accessibility and reduced-motion contracts, page caching, and the claim and
rights registries. Colours for classes, forms, publishers, branches, and
parties are names, never grades.

**Art:** pictures appear only as framed, captioned plates. The page-hero and
footer artwork is no longer referenced by any page; the files and their
manifest rows stay, because the manifest pins them.

**Consequences:** `npm run validate:design-tokens` now also fails on shadows,
rounded corners, capitals set by CSS, and keyframes outside
`src/app/styles/motion.css`, and it allows raw colours only in token blocks.
The Index presentation files touched by the token change need one
change-control record before release.

**One design system (owner, 2026-12-25):** every visual value and component
exists once, in the order tokens, components, chart kit, page patterns, pages.
A page contains no colour, size, spacing, easing, or chart drawing of its own.
What is missing is added to the system and shown on `/design-system` first.

- `/design-system` is drawn from a registry of the real components
  (`src/app/design-system/registry/`), one page for each group. Token values
  are read from `src/app/styles/tokens.css`, and each component's properties
  from its TypeScript types. It replaces the hand-written page, the separate
  chart gallery, and the EXP-002 pattern map
  (`src/lib/design/ui-pattern-map.ts`), which repeated the same list by hand.
- `DESIGN.md` keeps the rules that apply everywhere. The rule for using one
  component stands in its registry entry only.
- Two build gates hold this: `npm run validate:design-tokens` and
  `npm run validate:design-system`. The second fails on a shared component
  missing from the registry, a drawing made from data outside the chart kit, a
  hand-made control or a class that repeats a shared one, and a block of CSS
  copied between stylesheets. Findings older than a rule are counted per file
  in a baseline that only goes down, so they are the list of what the page
  rebuilds still owe.
- `/parties`, the Index appendix, the Pulse backtest, the Atlas map, and the
  other drawings listed there keep their old charts until their pages are
  rebuilt with the kit.
