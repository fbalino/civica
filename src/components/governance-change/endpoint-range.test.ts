import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EndpointRange } from "./EndpointRange";

const text = (min: number, max: number, count: number, isInverted = false) =>
  renderToStaticMarkup(
    createElement(EndpointRange, {
      row: {
        sensitivityMin: min,
        sensitivityMax: max,
        sensitivityWindowCount: count,
      },
      format: { digits: 0 },
      isInverted,
    }),
  ).replace(/<[^>]+>/g, "");

test("the range and the number of year pairs never read as one number", () => {
  assert.equal(text(16, 18, 6), "+16 to +18 over 6 pairs of years");
  assert.equal(text(-2, 0, 1), "−2 to 0 over 1 pair of years");
});

test("a scale whose low number is the favourable one prints the plain difference, like the change beside it", () => {
  assert.equal(text(-3, 5, 9, true), "−5 to +3 over 9 pairs of years");
});
