import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Breadcrumbs } from "./Breadcrumbs";
import { EditorialPage } from "./EditorialPage";

test("a trail starts at Home, links ancestors, and marks the current page", () => {
  const html = renderToStaticMarkup(
    createElement(EditorialPage, {
      breadcrumbs: [{ label: "About", href: "/about" }, { label: "Contact" }],
      children: null,
    }),
  );
  assert.match(html, /<nav [^>]*aria-label="Breadcrumb"/);
  assert.match(html, /<a href="\/">Home<\/a>/);
  assert.match(html, /<a href="\/about">About<\/a>/);
  assert.match(html, /<span aria-current="page">Contact<\/span>/);
});

test("every crumb carries the class that draws its separator", () => {
  const html = renderToStaticMarkup(createElement(Breadcrumbs, { items: [{ label: "World leaders" }] }));
  assert.equal(html.match(/<li /g)?.length, 2);
  assert.equal(html.match(/<li class="editorial-breadcrumbs-item"/g)?.length, 2);
});

test("no page builds its own reader breadcrumb markup", () => {
  const offenders = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx") && !file.endsWith("editorial/Breadcrumbs.tsx"))
    .filter((file) => readFileSync(`src/${file}`, "utf8").includes("editorial-breadcrumbs"));
  assert.deepEqual(offenders, []);
});
