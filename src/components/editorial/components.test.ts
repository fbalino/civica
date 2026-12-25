/** What the shared components send in the server's HTML. Keys and focus are in e2e/components.spec.ts. */
import assert from "node:assert/strict";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Button } from "./Button";
import { DataTable, type Column } from "./DataTable";
import { Checkbox, FieldGroup, Select, TextField } from "./Field";
import { Pagination } from "./Pagination";
import { Tag } from "./Tag";

interface Place {
  name: string;
  people: number | null;
}
const rows: Place[] = [
  { name: "Brask", people: 9 },
  { name: "Tamm", people: null },
  { name: "Arvenia", people: 48 },
];
const columns: Column<Place>[] = [
  { id: "name", label: "Country", cell: (row) => row.name },
  { id: "people", label: "People", numeric: true, priority: 2, sortValue: (row) => row.people, cell: (row) => row.people },
];
const table = (extra = {}) => renderToStaticMarkup(DataTable({ caption: "Places", columns, rows, rowKey: (row) => row.name, ...extra }));
const rowNames = (html: string) => [...html.matchAll(/<th[^>]*scope="row"[^>]*>([^<]*)/g)].map((match) => match[1]);

test("a table is already in order in the server's HTML, with gaps last", () => {
  const html = table({ sort: { by: "people", direction: "descending" } });
  assert.deepEqual(rowNames(html), ["Arvenia", "Brask", "Tamm"]);
  assert.match(html, /aria-sort="descending"/);
  assert.deepEqual(rowNames(table()), ["Brask", "Tamm", "Arvenia"]);
});

test("an empty cell says so, and names a kind of absence only when the column does", () => {
  const html = table();
  assert.match(html, /data-value-status="missing">Not on record/);
  assert.doesNotMatch(html, />—</);
  assert.match(table({ columns: [columns[0], { ...columns[1], absent: "withheld" }] }), /data-value-status="withheld">Withheld/);
});

test("zero is a value, not a gap", () => {
  const html = table({ rows: [{ name: "Nowhere", people: 0 }] });
  assert.match(html, /<td[^>]*>0<\/td>/);
  assert.doesNotMatch(html, /value-state/);
});

test("a limit draws the first rows of the order and says how many there are", () => {
  const html = table({ sort: { by: "people", direction: "descending" }, limit: { rows: 1, noun: "places" } });
  assert.deepEqual(rowNames(html), ["Arvenia"]);
  assert.match(html, /1 of 3 places/);
});

test("a limit that keeps its rows has every one in the page, the rest marked to wait", () => {
  const html = table({ sort: { by: "people", direction: "descending" }, limit: { rows: 1, noun: "places", keep: true } });
  assert.equal(rowNames(html).length, 3);
  assert.equal(html.match(/data-later/g)?.length, 2);
  assert.doesNotMatch(html.slice(0, html.indexOf("Arvenia")), /data-later/);
  assert.match(html, /1 of 3 places/);
});

test("the chosen row is brought up from below the ones in sight, and marked as standing apart", () => {
  const html = table({ sort: { by: "people", direction: "descending" }, limit: { rows: 1, noun: "places", keep: true }, selected: "Tamm" });
  assert.equal(html.match(/data-later/g)?.length, 1);
  assert.match(html, /<tr data-row="Tamm" data-apart=""[^>]*aria-current="true"/);
});

test("a table of countries can be searched, whole without scripts", () => {
  const element = DataTable({ caption: "Places", columns, rows, rowKey: ({ name }) => name, limit: { rows: 1, noun: "places", keep: true }, findCountry: true });
  const html = renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: {} as never }, element));
  assert.match(html, /role="combobox"[^>]*aria-label="Find a country: Places"/);
  assert.equal(rowNames(html).length, 3);
});

test("a stacked table keeps its meaning and carries the label of every cell", () => {
  const html = table({ narrow: "stack" });
  for (const role of ["table", "row", "columnheader", "rowheader", "cell"]) assert.match(html, new RegExp(`role="${role}"`));
  assert.match(html, /<td[^>]*data-label="People"/);
});

test("a table of things side by side keeps its meaning when a phone lays it out anew", () => {
  const html = table({ narrow: "columns" });
  for (const role of ["table", "row", "columnheader", "rowheader", "cell"]) assert.match(html, new RegExp(`role="${role}"`));
  assert.match(html, /data-narrow="columns" style="--columns:1"/);
});

test("a table of lines drops the labels on a phone and keeps its headings for screen readers", () => {
  const html = table({ narrow: "lines" });
  assert.match(html, /data-narrow="lines"/);
  assert.doesNotMatch(html, /data-label=/);
  for (const role of ["table", "columnheader", "rowheader", "cell"]) assert.match(html, new RegExp(`role="${role}"`));
});

test("a field ties its label, hint, and error to the control", () => {
  const html = renderToStaticMarkup(createElement(TextField, { id: "email", label: "Email", hint: "One address", error: "Write the whole address", required: true }));
  assert.match(html, /<label[^>]*for="email">Email<span[^>]*> \(required\)<\/span><\/label>/);
  assert.match(html, /<input[^>]*id="email"/);
  assert.match(html, /aria-describedby="email-hint email-error"/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /id="email-hint">One address</);
  assert.match(html, /id="email-error">Write the whole address</);
  const plain = renderToStaticMarkup(createElement(TextField, { label: "Name" }));
  assert.doesNotMatch(plain, /aria-invalid|aria-describedby/);
});

test("form attributes reach the control", () => {
  const select = renderToStaticMarkup(createElement(Select, { label: "Role", name: "role", defaultValue: "b", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] }));
  assert.match(select, /<select[^>]*name="role"/);
  assert.match(select, /<option value="b" selected="">B/);
  const box = renderToStaticMarkup(createElement(Checkbox, { label: "I understand", name: "confirm", value: "delete", required: true }));
  assert.match(box, /<input(?=[^>]*type="checkbox")(?=[^>]*required="")(?=[^>]*name="confirm")(?=[^>]*value="delete")/);
  assert.match(renderToStaticMarkup(createElement(FieldGroup, { legend: "Category", error: "Pick one" }, "x")), /<fieldset[^>]*aria-describedby="([^"]+)-error">.*id="\1-error">Pick one/);
});

const button = (props: ComponentProps<typeof Button>) => renderToStaticMarkup(createElement(Button, props));

test("a button passes on what a form needs, and holds still while busy", () => {
  const html = button({ type: "submit", name: "intent", value: "approve", children: "Approve" });
  assert.match(html, /<button(?=[^>]*type="submit")(?=[^>]*name="intent")(?=[^>]*value="approve")/);
  assert.match(button({ children: "Clear" }), /type="button"/);
  const busy = button({ type: "submit", busy: true, children: "Sending" });
  assert.match(busy, /type="button"/);
  assert.match(busy, /aria-busy="true"/);
  assert.doesNotMatch(busy, / disabled/);
});

test("a button with an address is a link, and a file is a plain one", () => {
  for (const [href, download] of [["/api/v1/elections?format=csv", undefined], ["https://example.org", undefined], ["/data.csv", "data.csv"], ["mailto:a@example.org", undefined]] as const) {
    const html = button({ href, download, children: "Get it" });
    assert.match(html, /^<a class="btn btn--primary" href="/);
  }
  assert.match(button({ href: "/country", arrow: true, children: "Countries" }), /href="\/country".*→/);
});

test("pages are links with addresses, and one page draws nothing", () => {
  const html = renderToStaticMarkup(createElement(Pagination, { page: 2, pageCount: 3, hrefFor: (page: number) => `?page=${page}` }));
  assert.match(html, /href="\?page=1"[^>]*>Previous|rel="prev"[^>]*href="\?page=1"/);
  assert.match(html, /Page 2 of 3/);
  assert.equal(renderToStaticMarkup(createElement(Pagination, { page: 1, pageCount: 1, hrefFor: String })), "");
});

test("a tag names in a frame, and marks a state without coloring its words", () => {
  assert.equal(renderToStaticMarkup(Tag({ children: "Beta" })), '<span class="tag">Beta</span>');
  assert.equal(renderToStaticMarkup(Tag({ tone: "warning", children: "Waiting" })), '<span class="tag tag--warning">Waiting</span>');
});
