import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EndpointRange } from "./EndpointRange";

const text = (min: number, max: number, count: number) =>
  renderToStaticMarkup(
    createElement(EndpointRange, {
      row: {
        sensitivityMin: min,
        sensitivityMax: max,
        sensitivityWindowCount: count,
      },
    }),
  ).replace(/<[^>]+>/g, "");

test("the range and the window count never read as one number", () => {
  assert.equal(text(16, 18, 6), "+16 to +18 6 windows compared");
  assert.equal(text(-2, 0, 1), "−2 to 0 1 window compared");
});
