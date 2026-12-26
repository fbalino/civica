<!--
  Phase 5 (content templating, runtime) — 2026-05-06: this file is now
  the source of truth for /about. The TSX shell at
  src/app/about/page.tsx renders it in three slices: the introduction,
  "Who makes it", and everything from {#how-it-works} on.

  IMPORTANT — only the prose sections live here. The links to what Civica
  publishes, the funding disclosure, the sources and their table, and the
  key to the source marks stay in TSX. Edit those there. Edit prose HERE.

  Substitution markers:
    {{state.X}}                 typed config from site-state.ts
    {{stats.X | "fallback"}}    live counters from getSiteStats()
                                (about doesn't currently use any)

  Heading anchors are explicit via the `{#anchor}` token —
  see src/lib/content/markdown/remark-civica-anchors.ts.

  Validate with: npm run validate:content-templates

  Registry markers (kept in this stripped authoring banner):
  PUBLIC_CLAIM: about.atlas-positioning
  PUBLIC_CLAIM: about.provenance-coverage
-->

Civica Atlas is a provenance-first comparative reference to how every country is governed. Provenance is the record of where a value came from, so the aim is a reference in which a reader can check a figure instead of taking it on trust. The atlas brings country profiles, political institutions, constitutions, elections and source-linked facts together, and it is the main thing Civica makes.

Civica publishes its methods and, where it holds figures from more than one publisher, shows where they differ. Some values remain unreconciled, and the project has not completed independent review.

## Who makes it {#standing-posture}

Civica is independently maintained by Fernando Baliño, who has final editorial responsibility. It does not have the formal review structures of the institutions it cites. What it offers in the meantime is work that can be inspected: versioned methods, visible beta labels, source records and a history of corrections.

Those institutions shape the approach. Our World in Data is an important reference for presenting public data openly, V-Dem supplies a widely used classification of political regimes, and the World Bank, IMF, UN agencies, OECD and other established publishers provide much of the data underneath.

## How a figure is chosen {#how-it-works}

When publishers report different values for the same country and measure, Civica chooses one by fixed rules, a process called reconciliation: a measurement goes before a forecast, the newest reading goes first for figures that change quickly, and on equal dates the national statistics office or original producer goes before a publisher that repeats it. A disagreement larger than a set margin is opened for a person to review instead of being settled silently, and names and other facts that rarely change keep the Factbook's wording until a reviewer approves a change. Not every fact goes through these rules yet, and not every statement on the site can yet be traced to its source.

[How we approach data](/methodology/approach) follows one real figure through the rules, and the [reconciliation method](/country/methodology/reconciliation) is the full specification.

## What is experimental {#methodology}

Four things are labelled beta, which marks a method of Civica's own that no outside expert has reviewed. The original Civica Index combined several indicators into a single score; it is kept for the record, and Civica does not recommend ranking countries with it. Civica Pulse is a log of governance events sorted with the help of AI models. Classification of new reports has been paused since December 13, 2026. The log shows the most recent completed run, so it is not a continuous measure of governance change, and its numerical effects have not been validated on a representative sample or reviewed independently. Both stay in beta while we test whether they measure what they claim to, how sensitive they are to choices of method, what they add to existing indicators and where they fail.

The other two are the reconciliation rules described above and the Power and Transfer Ledger, a prototype that records how long current executives have held office. Civica Conditions, peer grouping (which countries are compared with one another) and the coverage audits (counts of how much carries a source) have published methods and no beta label, although documentation is no substitute for independent review. The [methodology page](/methodology) lists them all.

## How AI is used {#ai-use}

AI tools help build this site. They write code and draft text, classify Pulse events, extract some figures from documents, answer questions in Ask Civica and have produced some of the illustrations. None of them is an author or an independent reviewer, and Fernando Baliño remains responsible for what the project publishes.

**Code, planning, and internal audits.** OpenAI Codex, Anthropic's Claude and Claude Code, and Google Gemini have drafted code and documentation, inspected the repository, run tests, researched candidates and criticized methods, and Fable 5 is used for consequential design choices. These systems can find defects and propose changes, but their work stays subject to version control, tests, checks on data and claims, and human acceptance. Agreement between agents is not independent peer review or academic validation. Some earlier sessions lack complete records of model and version, and what is missing is left unknown.

**Production research systems.** Under its current `pulse-v2.16-beta` rules, Pulse asks four models from different companies to classify each event: OpenAI GPT-5.6 Terra, Anthropic Claude Sonnet 5, Moonshot Kimi K3 and xAI Grok 4.5. They are run through subscription command-line tools, and every run that classifies an event sends it to a person for review. A separate Claude Sonnet 5 pass tries to refute the result, and another decides which jurisdiction the event belongs to. Rows kept from earlier panels, run through paid APIs (including DeepSeek V4 Flash, GLM 4.7 and Claude Haiku 4.5), stay labelled with their version. Agreement among models does not establish truth, and Pulse remains experimental until people have evaluated the current method on new events. Two trial runs with GPT-5.3 Codex Spark tested the coding instructions and the workspace. Their labels are for diagnosis only, can never serve as a reference standard and say nothing about how reliable or valid human coding would be. Claude Haiku 4.5 also writes some review and bill summaries and extracts selected tables, such as those in Statistics South Africa PDFs. A summary never changes how an event is classified or any number, but summaries and extracted figures can still contain errors.

**Reader assistance.** Ask Civica uses Claude Sonnet 4.6 to answer questions from context the site supplies. Its answers are not checked facts, citations, corrections or research results.

**Prose and illustrations.** Codex and Claude have helped draft and check [The Record](/blog), Civica’s articles, and Codex, Claude and Gemini the text of product, policy and method pages, although earlier writing was not attributed to a model sentence by sentence. Illustrations on landing and essay pages, and the archived launch engravings, were made with Codex-driven image generation, and the first set lacks complete records of prompts, reference images and model versions. Country pages use data-drawn header bands and real photographs of parliament buildings instead. The [imagery policy](/licensing#imagery) explains this limit and how to request a correction. Fernando Baliño is the named author because authorship records human responsibility, which includes approving what is published. Tools are disclosed as assistance.

The machine-readable [AI-use record](https://github.com/fbalino/civica/blob/main/data/research/ai-use-disclosure-v1.json) lists each material role, system, control and limitation under the version `civica-ai-use-disclosure/v1`. It is updated when a production model, provider, role, publication boundary or record-retention policy changes.

## How to use and cite it {#open-and-free}

The site is free to read and needs no account. What you may reuse depends on who published the figure. The CIA Factbook archive is in the public domain and Wikidata is released under CC0, a dedication that waives copyright, while other publishers attach non-commercial or other terms of their own. Pages show a source's license where it is recorded, although that coverage is not yet complete. The code is publicly visible on GitHub but is not open source: its license reserves all rights and grants no general right to copy, modify, redistribute or build a service from it. [Licensing](/licensing#reuse) sets out the terms source by source.

To cite a figure, name its publisher and year, and give the address of the Civica page and the date you read it. Methodology pages offer ready-made citations, and the [API documentation](/api-docs) describes how to retrieve data.

Country page headers are drawn from data (parliamentary seats or a country outline), and country pages show real photographs of parliament buildings from Wikimedia Commons where available; see [photographs](/licensing#photographs). Landing and essay pages carry AI-assisted illustrations, which are not documentary photographs; see the [imagery policy](/licensing#imagery) for tools, records, review and reuse rights.

## Report a mistake {#report}

If a figure or record looks wrong, use the [data issue form](/report-data-issue), which gives you a receipt. The [policies page](/policies) explains how reports are handled; response times are best-effort. Academics who would like to review the methods, cite the data or collaborate are asked to [get in touch](/contact), because external review is an explicit goal of the project.

## Language {#language}

Civica Atlas has an English interface and English editorial copy. It does not currently offer a translated interface. Names or passages recorded from a source can appear in another language. They are shown as recorded and are not a Civica translation unless a visible label explicitly says so.

For the names of countries, people and institutions, Civica distinguishes the English display form from the source's, the native, the official and the transliterated forms only when the source gives enough evidence of language, script, role, source, edition and translation or transliteration status. Where that evidence is missing it stays missing, and Civica does not infer it from spelling or script. Constitution search covers the English version supplied by the Constitute Project; what the original language was and how the text was translated are unknown and labelled that way.
