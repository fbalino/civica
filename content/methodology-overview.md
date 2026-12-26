<!--
  Phase 5 (content templating, runtime) — 2026-05-06: this file is the
  prose source of truth for the prose-only blocks on /methodology.
  The TSX shell at src/app/(reader)/methodology/page.tsx wraps it via
  multiple <MarkdownContent slice={...}> invocations.

  IMPORTANT — the per-section intro paragraphs for the FIVE entry-
  bearing sections (start-here, reconciliation, scoring, pulse,
  peer-grouping) live in the TSX SECTIONS typed array, NOT here. The
  cards rendered for those sections are rich React (link + beta pill +
  blurb) and don't translate to markdown without losing visual
  fidelity. Per content-templating audit v1.0 §3.2, the SECTIONS
  array stays in TSX.

  THIS file carries:
    - the three prose-only sections: BETA meaning, Not yet published,
      Get in touch
  Each prose-only section uses an explicit `{#anchor}` id that the
  TSX shell slices on. The page subtitle/lead-in is rendered by the
  TSX shell directly; not duplicated here.

  Substitution markers:
    {{state.X}}                 typed config from site-state.ts
    {{ctx.X}}                   pre-computed helpers materialised
                                by the TSX shell

  Validate with: npm run validate:content-templates
-->

## What Beta means {#beta-meaning}

A Beta label marks a method that is Civica's own and that no outside expert has yet reviewed: the Civica Index, the Pulse classifier and the reconciliation rules, among others. Review may change them, and changes are recorded in a change log.

Methods that Civica only cites carry no Beta label, because they stand on their publisher's authority. These include V-Dem's Regimes of the World, the World Bank's country classifications and the regime classifications of Bjørnskov and Rode and of Cheibub, Gandhi and Vreeland.

## What is not yet published {#not-yet-published}

Some particular decisions are recorded only in internal working documents: which Wikidata statement to use, how to mark a value as a forecast or a measurement, how to separate trade in goods from trade in goods and services, how the list of fact types grows, how monarchies are coded and which sources are accepted. A later release may publish a reviewed subset. Until then, the public methodology pages identify the decisions they can support and leave the remaining working records unpublished.

## Get in touch {#get-in-touch}

If you find a gap in a method, want to propose an improvement or are interested in reviewing the work formally, please [contact us](/contact). External review is an explicit goal of the project.
