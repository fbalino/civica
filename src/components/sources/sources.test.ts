import "@/components/charts/ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { parse } from "node-html-parser";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SAMPLES } from "@/app/design-system/registry/sample-sources";
import { CALCULATION_NOTES, createSourceNotes } from "@/lib/provenance/source-notes";
import { factFormat } from "@/lib/factbook/reconcile/fact-format";
import { InfoNote } from "./InfoNote";
import { SourceCard } from "./SourceCard";
import { SourceCardBody, type SourceCardBodyProps } from "./SourceCardBody";
import { SourceComparison, SourceComparisonList } from "./SourceComparison";
import { SourceMark } from "./SourceMark";
import { SourceLine, SourceNotes } from "./SourceNotes";

const render = (element: ReactElement) => parse(renderToStaticMarkup(element));
const words = (element: ReactElement) => render(element).textContent.replace(/\s+/g, " ").trim();
const card = (props: Partial<SourceCardBodyProps>) =>
  h(SourceCardBody, { value: "4.2M", when: "2025", state: { status: "ready", panel: SAMPLES.differ.panel }, onRetry: () => {}, ...props });

test("the figure is a link that says its name, its value, and that sources differ", () => {
  const link = render(h(SourceCard, { ...SAMPLES.differ, label: "Population", value: "4.2M", place: "Sample Country" })).querySelector("a")!;
  assert.equal(link.getAttribute("aria-label"), "Population, Sample Country: 4.2M, sources differ");
  assert.equal(link.getAttribute("aria-haspopup"), "dialog");
  // Without scripts it still leads somewhere that explains the choice.
  assert.equal(link.getAttribute("href"), "/country/methodology/reconciliation#how-civica-chooses");
  const agreeing = render(h(SourceCard, { ...SAMPLES.same, label: "Birth rate", value: "9.8" })).querySelector("a")!;
  assert.equal(agreeing.getAttribute("aria-label"), "Birth rate: 9.8");
  const disputed = render(h(SourceCard, { ...SAMPLES.review, label: "Inflation", value: "4.7%" }));
  assert.match(disputed.querySelector("a")!.getAttribute("aria-label")!, /under review$/);
  assert.match(disputed.textContent, /under review/);
});

test("a number keeps its unit, and the two dots come after both", () => {
  const differing = SAMPLES.differ;
  const link = render(h(SourceCard, { ...differing, label: "Life expectancy", value: "78.3", unit: "years" })).querySelector("a")!;
  assert.equal(link.getAttribute("aria-label"), "Life expectancy: 78.3 years, sources differ");
  assert.equal(link.textContent, "78.3\u00a0years");
  assert.match(link.innerHTML, /years<span class="source-figure__differs"/);
  const many = render(h(SourceCard, { ...differing, label: "Rate", value: "5.9", unit: "per 1,000 live births" })).querySelector(".source-figure__end")!;
  assert.equal(many.textContent, "births", "only the last word is held on the line of the dots");
  // Where a comparison stands right below, the dots would say it twice. A screen reader still hears it.
  const quiet = render(h(SourceCard, { ...differing, label: "Life expectancy", value: "78.3", unit: "years", mark: false })).querySelector("a")!;
  assert.equal(quiet.querySelector(".source-figure__differs"), null);
  assert.match(quiet.getAttribute("aria-label")!, /sources differ$/);
});

test("the card says a unit once, whichever figure it prints", () => {
  const panel = SAMPLES.family.panel;
  const figure = (props: Partial<SourceCardBodyProps>) => render(card({ value: "78.3", unit: "years", when: "2024", ...props })).querySelector(".source-card__figure")!.textContent;
  for (const props of [{ state: { status: "loading" } }, { state: { status: "ready", panel } }, { state: { status: "ready", panel }, outdated: true }] as Partial<SourceCardBodyProps>[]) {
    assert.equal(figure(props).match(/years/g)?.length, 1);
  }
  // A page that prints figure and unit as one, when the record has changed since.
  assert.equal(figure({ value: "78.3 years", unit: undefined, state: { status: "ready", panel }, outdated: true }).match(/years/g)?.length, 1);
});

test("every value and gap in a row has its unit", () => {
  const row = words(h(SourceComparison, { panel: SAMPLES.family.panel, size: "row" }));
  assert.match(row, /Life expectancy ?78\.3 years/);
  for (const key of ["birth_rate", "infant_mortality_per_1000", "maternal_mortality_per_100000", "fertility_rate", "life_expectancy_years"]) {
    const format = factFormat(key);
    assert.ok(format.unit, key);
    assert.notEqual(format.gapUnit, "", key);
  }
});

test("the card gives the value, the reason, the records, and then the steps", () => {
  const text = words(card({}));
  const order = ["4,184,688", "in 2025", "The newest measurement.", "World Bank", "United Nations", "IMF", "Compilations, not independent evidence", "CIA World Factbook", "Wikidata", "Every step", "How Civica chooses"];
  let from = 0;
  for (const part of order) {
    const at = text.indexOf(part, from);
    assert.ok(at >= from, `${part} is missing or out of order`);
    from = at;
  }
  assert.match(text, /The two figures printed for 2025 are 2\.3% apart, a Civica calculation\./);
  assert.match(text, /IMF forecast for 2031/);
  assert.match(text, /CC BY 4\.0/);
  assert.match(text, /Public domain/);
  assert.doesNotMatch(text, /CC-BY|US-PUBLIC/, "no licence is printed as its code");
});

test("the figure is on the card before the records are, and stays when they do not come", () => {
  for (const status of ["loading", "error"] as const) {
    const html = render(card({ state: { status } }));
    assert.match(html.textContent, /4\.2M/);
    assert.match(html.textContent, /in 2025/);
  }
  assert.ok(render(card({ state: { status: "loading" } })).querySelector('[role="status"]'));
  assert.match(render(card({ state: { status: "error" } })).querySelector('[role="alert"]')!.textContent, /Try again/);
});

test("a page older than its record keeps its own figure and says so", () => {
  const text = words(card({ outdated: true }));
  assert.match(text, /^4\.2M/);
  assert.match(text, /This record changed after the page was made/);
});

test("a fact without a usable record shows no figure and why", () => {
  const text = words(card({ value: "No value", when: null, state: { status: "ready", panel: SAMPLES.unused.panel } }));
  assert.match(text, /No value/);
  assert.match(text, /Outside the range this fact can take, 0% to 100%/);
  assert.doesNotMatch(text, /trillion|2,010/);
});

test("figures in other prices never share a scale", () => {
  assert.equal(render(card({ state: { status: "ready", panel: SAMPLES.forecast.panel } })).querySelector(".source-lanes"), null);
  assert.ok(render(card({})).querySelector(".source-lanes"));
});

test("a forecast has its own shape and one record alone is filled", () => {
  const html = render(h(SourceComparison, { panel: SAMPLES.differ.panel, size: "figure" }));
  const drawn = html.querySelectorAll(".chart-row .chart-dot");
  assert.equal(drawn.filter((mark) => !mark.classNames.includes("chart-dot--hollow")).length, 1);
  assert.deepEqual(drawn.map((mark) => mark.tagName.toLowerCase()).filter((tag) => tag === "path").length, 1);
});

test("the three sizes say the same gap, each marked as Civica's", () => {
  for (const size of ["inline", "row", "figure"] as const) {
    const text = words(h(SourceComparison, { panel: SAMPLES.differ.panel, size }));
    assert.match(text, /2\.3%/, size);
    assert.match(text, /Civica calculation/, size);
  }
  const marked = words(h(SourceComparison, { panel: SAMPLES.differ.panel, size: "inline", gapMark: "[a]" }));
  assert.match(marked, /\[a\]$/);
  assert.doesNotMatch(marked, /Civica calculation/);
});

test("a row says when both figures are one producer's", () => {
  assert.match(words(h(SourceComparison, { panel: SAMPLES.same.panel, size: "row" })), /The same in 2024, one producer/);
  assert.doesNotMatch(words(h(SourceComparison, { panel: SAMPLES.differ.panel, size: "row" })), /apart, one producer/);
});

test("a figure carries every record as a table", () => {
  const rows = render(h(SourceComparison, { panel: SAMPLES.differ.panel, size: "figure" })).querySelectorAll("table tbody tr");
  assert.equal(rows.length, SAMPLES.differ.panel.rows.length);
  assert.match(rows[0].textContent, /World Bank[^]*4,184,688[^]*2025[^]*Shown/);
});

test("a record that cannot be drawn is listed under the scale with its figure and the reason", () => {
  const off = (panel: typeof SAMPLES.differ.panel) => render(h(SourceComparison, { panel, size: "figure" })).querySelector(".source-off")?.textContent.replace(/\s+/g, " ");
  assert.match(off(SAMPLES.aside.panel)!, /Not on this scale.*CIA World Factbook.*82,011.*2024\. Not used\. A reviewer chose another record\./);
  assert.match(off(SAMPLES.measures.panel)!, /IBGE.*1\.9%.*2026\. Four-quarter accumulated, year-on-year\./);
  assert.equal(off(SAMPLES.differ.panel), undefined);
});

test("a set-aside record is counted apart, named apart, and keeps its figure in the table", () => {
  const { panel } = SAMPLES.aside;
  assert.match(words(h(SourceComparison, { panel, size: "row" })), /2 sources, 1 not used/);
  const figure = render(h(SourceComparison, { panel, size: "figure" }));
  assert.match(figure.textContent, /Sources: World Bank and United Nations\. Held and not used: CIA World Factbook\./);
  assert.match(figure.querySelectorAll("table tbody tr").at(-1)!.textContent, /CIA World Factbook.*82,011/);
});

test("a figure that failed its range check is not repeated as the publisher's", () => {
  const text = words(h(SourceComparison, { panel: SAMPLES.unused.panel, size: "figure" }));
  assert.doesNotMatch(text, /trillion|2,010/);
  assert.match(text, /Not used/);
});

test("the UN's own service is never said to repeat another producer", () => {
  const row = render(h(SourceComparison, { panel: SAMPLES.differ.panel, size: "figure" })).querySelectorAll("table tbody tr").find((tr) => /United Nations/.test(tr.textContent))!;
  assert.match(row.textContent, /UN projection made in 2024/);
  assert.doesNotMatch(row.textContent, /another producer/);
});

test("a list puts the widest gap first and leaves out facts with one measurement", () => {
  const panels = [SAMPLES.years, SAMPLES.words, SAMPLES.family, SAMPLES.same, SAMPLES.differ, SAMPLES.forecast].map(({ panel }) => panel);
  const html = render(h("div", null, h(SourceComparisonList, { panels })));
  assert.deepEqual(html.querySelectorAll("summary > b").map((title) => title.textContent), ["Population", "Life expectancy", "Birth rate", "Unemployment"]);
  assert.equal(html.querySelectorAll("details.source-row[open]").length, 1);
});

/* ── Numbered notes ─────────────────────────────────────────────────── */

const registry = () =>
  createSourceNotes({
    publishers: {
      wb: { source: "world_bank", retrievedAt: "2026-10-02" },
      cia: { source: "cia_factbook", name: "The Factbook", edition: "Archived edition", retrievedAt: "2026-01-23", url: "https://example.org/" },
      ipu: { source: "ipu_parline", retrievedAt: null },
    },
    calculations: { ...CALCULATION_NOTES, share: "Civica divided the seats." },
  });

test("numbers follow the order of reading, whatever order the sources are declared in", () => {
  const notes = registry();
  const page = h(
    "main",
    null,
    h("p", null, "First", h(SourceMark, { notes: notes.cite("ipu", "share") })),
    h("p", null, "Again", h(SourceMark, { notes: notes.cite("gap", "wb", "ipu") })),
    h(SourceNotes, { notes: notes.list() }),
  );
  const html = render(page);
  const marks = html.querySelectorAll("sup a");
  assert.deepEqual(marks.map((mark) => mark.textContent), ["1", "a", "1", "2", "b"]);
  const first = [...new Set(marks.map((mark) => mark.textContent))];
  assert.deepEqual(first.filter((mark) => /\d/.test(mark)), ["1", "2"]);
  assert.deepEqual(html.querySelectorAll(".source-notes__mark").map((mark) => mark.textContent), ["1", "2", "a", "b"]);
  for (const mark of marks) assert.ok(html.querySelector(mark.getAttribute("href")!), `${mark.outerHTML} leads nowhere`);
  // The Factbook is declared and never cited, so it is not listed.
  assert.doesNotMatch(html.textContent, /The Factbook/);
  assert.equal(marks[0].getAttribute("aria-label"), "Source 1: IPU Parline");
  assert.match(marks[1].getAttribute("aria-label")!, /worked out by Civica/);
});

test("a source cited after the list, or never declared, is an error and not a missing note", () => {
  const notes = registry();
  notes.cite("wb");
  notes.list();
  assert.throws(() => notes.cite("cia"), /after the page's notes were listed/);
  assert.throws(() => registry().cite("nobody" as "wb"), /No note is registered/);
});

test("letters go on after z", () => {
  const calculations = Object.fromEntries(Array.from({ length: 28 }, (_, i) => [`c${i}`, `Sum ${i}`]));
  const notes = createSourceNotes({ publishers: {}, calculations });
  const marks = Object.keys(calculations).map((key) => notes.cite(key as never)[0].mark);
  assert.deepEqual([marks[0], marks[25], marks[26], marks[27]], ["a", "z", "aa", "ab"]);
});

test("the full note states edition, terms, and whether the source is still updated", () => {
  const notes = registry();
  const line = notes.cite("cia", "wb", "share");
  const text = words(h(SourceNotes, { notes: notes.list() }));
  assert.match(text, /The Factbook ?Archived edition\. Read January 23, 2026\./);
  assert.match(text, /Public domain/);
  assert.match(text, /Fixed edition/);
  assert.match(text, /Updated by its publisher/);
  const renderedLine = render(h(SourceLine, { notes: line }));
  assert.equal(renderedLine.querySelectorAll('a[href="#source-cia"]').length, 1);
  // Short publisher names on the visible line; calculation text tucked behind InfoNote.
  assert.equal(renderedLine.querySelector('a[href="#source-wb"]')?.textContent, "World Bank");
  assert.ok(renderedLine.querySelector('button[aria-label="Worked out by Civica"]'));
  assert.match(renderedLine.querySelector(".info-note__static")!.textContent, /Civica divided the seats\./);
});

test("InfoNote provides an icon button with accessible name and a disclosure fallback for no-script and print", () => {
  const html = render(h(InfoNote, { label: "About this chart", children: h("p", null, "Series definition and links.") }));
  const trigger = html.querySelector("button.info-note__trigger")!;
  assert.equal(trigger.getAttribute("aria-label"), "About this chart");
  assert.equal(trigger.getAttribute("aria-haspopup"), "dialog");
  const fallback = html.querySelector("details.info-note__static")!;
  assert.match(fallback.querySelector("summary")!.textContent, /About this chart/);
  assert.match(fallback.textContent, /Series definition and links\./);
});
