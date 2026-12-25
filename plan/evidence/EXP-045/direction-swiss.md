# Chosen direction: Swiss (owner decision, 2026-12-25). This replaces Ledger everywhere, including in any prompt that still says "ledger mockup".
Owner's words, condensed: the Swiss design is by far the most beautiful: its styling, typography, grid, layout and general colours. Colouring by type of government is fine on the Atlas map. The bright orange background on the country page is too much; the small coloured dot beside the country is fine. Adapt Swiss with the good parts of Ledger. Charts and diagrams should load in with animations like the ones in the "AI Capex" project (repo: /Users/fernandobalino/Projects/watershed, READ-ONLY).

Visual reference: feat-visual-system/mockups/12-24-2026-directions/system/ (tokens.css, system.css, *.html); notes in scratchpad/dir-system.md. The revised reference will be .../swiss/ when it exists; prefer it.

## Look
- One grotesque family (Civica Grotesk, derived from Overused Grotesk, OFL) for everything; near-white neutral ground, ink, 1px hairlines and 2px section rules, 1440 grid, radius 0 on containers and controls, no shadows. Dark theme is neutral near-black.
- Country pages: neutral masthead, very large country name in ink, small class dot, the painting as a framed captioned plate, locator map in ink. No saturated colour fields behind text anywhere on country pages.
- Strong colour is for data. Government-class colours appear on world maps, their legends and small dots beside country names. Inside a country, parties may use the validated party palette (not grey-only) so chambers and elections are readable.
- From Ledger: numbered source notes beside figures (numbers = publishers, letters = Civica arithmetic) where a figure has several sources; one finding headline per chart; the four answers first (who governs, last transfer, who controls the legislature, next election); restrained rules hierarchy.
- From Plates: letter picker for the A to Z on phones; "48 held, 50 needed"; interval band across a distribution.

## Honesty
- No Civica-made classification. The map uses Bjornskov-Rode's own published six-way "DD category" (parliamentary, mixed, presidential democracy; civilian, military, royal dictatorship) once that column is loaded, with V-Dem Regimes of the World as the second view. Do NOT use the present regime_type_cgv values: Civica reconstructed them from br_pres and its own keyword parser, and they are wrong for Ireland, Finland, Poland and others.
- Class colours are names, not verdicts: similar lightness, no green-to-red order, no hatch that marks "bad" classes.
- Undated leaders never get a drawn duration. Country names, not ISO codes, in lists. Coding year on every party position; none coded before 2010 or shared between parties. Reconciled population. Required image disclosure wording linking to /licensing#imagery. Full publisher scales on evidence charts. Hues under 3:1 carry an outline or label.
- Phones: real menu, fading scroll edges, short home page, no dropped or colliding chart labels.

## Motion (modelled on watershed/DESIGN.md "Motion" and its CSS modules)
Tokens: quick 120ms (hover, press); base 200ms (popover, dimming); slow 340ms (arrivals, sheets); draw 700ms (first drawing of a figure, once); stagger-step 38ms; ease-out cubic-bezier(.23,1,.32,1) for things arriving; ease-in-out cubic-bezier(.77,0,.175,1) for things that travel or draw; linear only for a continuous drift on a hovered flow.
Rules:
1. Headlines, numbers, axes and labels are readable from the first frame. Text never slides. The drawing builds; the answer does not wait for it.
2. The drawing follows the meaning: time draws left to right, amounts grow from their baseline, power travels from voters outward, distributions settle rank by rank, maps arrive region by region or class by class.
3. Total time for a figure is about one second: stagger is capped at the draw duration, never item count times step.
4. Only opacity, transform, clip-path and stroke-dashoffset animate. Marks scale from about .94, never from 0 for areas.
5. Play once, when the figure first enters the viewport. No replay on scroll back, no scroll-jacking, no looping decoration.
6. Server HTML is complete and visible. The start state is applied only by script to figures not yet seen; above-the-fold figures use CSS `backwards` animation. No JS, print and saved pages show the finished figure. No layout shift.
7. prefers-reduced-motion: nothing moves; the figure appears with one short fade. Interactions stay instant.
8. State changes (switch map layer, filter, sort, select a country) transition from the old state to the new with the same tokens, interruptible, keyed by entity.
Per form: hemicycle seats fill party by party from the left, then the majority line draws; seat and share bars grow from zero in reading order; trend lines draw along time, the interval band fades after, the latest dot lands last; government map draws voters, then each connection from actor to body, then the body settles; world map classes fade in one after another in legend order, legend counts with them; strips and beeswarms settle outward from the median and the selected country lands last; slope charts draw from the first date to the second; coverage matrix fills column by column; calendar marks land in date order; election rounds draw round one, then round two; areas settle by rank; sparklines in tables draw together, no per-row delay beyond the cap.

## The signature: showing where sources differ (owner decision, 2026-12-25)
Owner: Civica's methodology went through many rounds and is what separates it from other projects. "The main thing we are trying to do is be the source that displays the differences between other sources", then choose the best one by our methodology. Preserve that.
Therefore:
1. Nothing in the redesign may simplify away the resolver: source precedence, producing-family independence, projections kept apart from measurements, disputes, vintages, rejected rows, the six-step decision trace, `/api/facts/:jurisdictionId/:factKey/panel`, the publisher-attribution registry. Methodology text and rules are not edited by design lanes. This is choosing BETWEEN publishers by a documented rule; it is different from Civica inventing a classification, which stays out.
2. Make it visible. Design-system component `SourceComparison`, with three sizes built from ONE data model (FactSourcePanel / ResolverOutput):
   - inline: value, its source, and a small mark that says how many sources Civica holds and whether they agree ("4 sources, 2% apart"). Single-source facts say "1 source". Never a green tick: agreement is described, not scored.
   - open row or panel: every source on ONE native scale as a dot strip: chosen value filled and named "Shown", alternatives open, projections with a distinct open mark, same-family republishers joined to their producer so they never look like independent support, rejected values listed with their reason and kept off the scale. Beside it, one plain sentence saying why this one was chosen ("Newest measurement from the producing institution"), then the full trace.
   - figure: for headline facts (population, GDP, area, life expectancy and others with several sources) a full chart with values, years, spread and the reason.
   Different years, units, price bases or definitions are labelled and never placed on one scale as if comparable. Spread is a Civica calculation and carries its lettered note.
3. Country pages: the opening uses the inline form for its figures. A section named "Where sources differ" near the top of the almanac lists that country's facts with more than one source, widest gap first, each opening to its comparison. The home page explains the idea in one worked, real example. Data today: 17,517 facts, 4,315 with more than one source, 458 with two or more independent producers; use live counts, never these literals.
4. Motion: sources arrive on the scale one by one, the chosen one fills last, then the reason appears.

## Colour inside country pages (owner decision, 2026-12-25)
The first Swiss prototype's country charts were black, white and grey. Give them interesting colour, defined once in the design system:
- A named data palette with roles, not page choices: party slots (six to eight), series slots for publishers or indicators (stable: the same publisher keeps its colour on every page), branch-of-government hues (executive, legislative, judicial, electorate) for the government map, a sequential ramp with real chroma for amounts and coverage, a neutral diverging pair, one highlight for the country being read, neutrals for context and absence.
- Rich but orderly: saturated enough to match the Swiss map, similar visual weight, validated for colour blindness in both themes. Neutral page, coloured data; no coloured backgrounds behind text.
- Class-of-government hues keep their meaning on maps and dots; avoid reusing the same hue right beside them with another meaning.

## One design system (owner decision, 2026-12-25)
Every visual value and component exists once: tokens -> primitives -> chart kit -> page patterns -> pages. A page contains no colour, size, spacing, easing or chart drawing of its own. If something is missing, add it to the system and to /design-system first, then use it. /design-system shows every component and chart in both themes with its states, props and the rule for using it, generated from the real components so it cannot go stale. Gates fail the build on: undefined or unused tokens, raw values, duplicate components, a chart drawn outside the kit, a component missing from /design-system.
