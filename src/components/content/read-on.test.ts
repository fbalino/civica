import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement as h, Fragment } from "react";

import { foldContents } from "./ReadOn";

test("a fold is named by the parts inside it", () => {
  const { hint, words } = foldContents([h("p", null, "First, the rule."), h("h3", null, "Weights"), h("p", null, "Text"), h("h3", null, "Missing ", h("code", null, "values"))]);
  assert.equal(hint, "Weights, Missing values");
  assert.equal(words, 7);
});

test("a fold without parts is named by how it begins, cut between words", () => {
  const { hint } = foldContents(h(Fragment, null, "\n", h("p", null, "Left unadjusted, that stamp reads as fresher than a primary publisher’s actual ", h("em", null, "measurement"), " carrying a one-year-older date.")));
  assert.equal(hint, "Left unadjusted, that stamp reads as fresher than a primary publisher’s actual measurement…");
  assert.equal(foldContents(h("p", null, "Short.")).hint, "Short.");
});
