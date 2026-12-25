import assert from "node:assert/strict";
import test from "node:test";

import type { ConstitutionArticle } from "@/lib/db/queries-constitution";
import { buildConstitutionOutline } from "./article-nav";
import { readingGuide } from "./reading-guide";

const guideOf = (...sections: [html: string, topics?: string[]][]) =>
  readingGuide(buildConstitutionOutline(sections.map(([html, topics = []], i) => ({ sectionId: `section/${i + 1}`, headingLabel: "", topics, html: html as ConstitutionArticle["html"] }))));

test("an article without topics falls back on those of the part around it, so the margin is not left empty", () => {
  const { stops, parts } = guideOf(
    ["<h2>Chapter I. RIGHTS</h2>"],
    ["<h3>Article 1</h3>", ["freerel"]],
    ["<h3>Article 2</h3>"],
    ["<h3>Article 3</h3>"],
    ["<h3>Article 4</h3>", ["strike"]],
    ["<h2>Chapter II. NOTHING MARKED</h2>"],
    ["<h3>Article 5</h3>"],
  );
  const said = stops.map(({ id, topics, part }) => [id, topics.join("+") || (part === undefined ? null : `${parts[part].name}: ${parts[part].topics.join("+")}`)]);
  assert.deepEqual(said, [
    ["sec-section-1", "Rights: freerel+strike"],
    ["sec-section-2", "freerel"],
    // Article 3 would say the same as Article 2, so it is not a stop of its own.
    ["sec-section-3", "Rights: freerel+strike"],
    ["sec-section-5", "strike"],
    ["sec-section-6", null],
  ]);
});

test("a chapter without a marked topic takes those of the part that holds it", () => {
  const { stops, parts } = guideOf(["<h2>Title I. THE STATE</h2>", ["terr"]], ["<h3>Chapter I. The Flag</h3>"], ["<h4>Article 1</h4>"]);
  assert.deepEqual(stops.map(({ topics, part }) => [topics, part === undefined ? null : parts[part].name]), [[["terr"], null], [[], "The State"]]);
});
