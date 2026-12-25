import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_PAYLOAD_BUDGET,
  PAYLOAD_BUDGETS,
  payloadBudgetBlocksBuild,
  payloadBudgetErrors,
  payloadBudgetFor,
  unmeasuredPayloadsBlockBuild,
} from "./payload-budget";

test("a page over its limit fails for the payload that grew", () => {
  const { html, rsc } = payloadBudgetFor("/elections");
  assert.deepEqual(payloadBudgetErrors([{ path: "/elections", html, rsc }]), []);
  const errors = payloadBudgetErrors([{ path: "/elections", html, rsc: rsc + 1 }]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^\/elections: RSC is /);
});

test("a page without an entry gets the default limit", () => {
  assert.equal(payloadBudgetFor("/a-new-page"), DEFAULT_PAYLOAD_BUDGET);
  assert.equal(
    payloadBudgetErrors([
      { path: "/a-new-page", html: DEFAULT_PAYLOAD_BUDGET.html + 1, rsc: 0 },
    ]).length,
    1,
  );
});

test("a pattern covers one path segment and an exact route wins", () => {
  const country = PAYLOAD_BUDGETS.find((budget) => budget.route === "/country/[slug]");
  assert.equal(payloadBudgetFor("/country/uruguay"), country);
  assert.notEqual(payloadBudgetFor("/country/uruguay/civica-data"), country);
  assert.equal(
    payloadBudgetFor("/compare?c=france"),
    PAYLOAD_BUDGETS.find((budget) => budget.route === "/compare"),
  );
});

test("each route has one entry, and every pattern names a sample it matches", () => {
  const routes = PAYLOAD_BUDGETS.map((budget) => budget.route);
  assert.equal(new Set(routes).size, routes.length);
  for (const budget of PAYLOAD_BUDGETS) {
    if (budget.sample) assert.equal(payloadBudgetFor(budget.sample), budget);
  }
});

test("an oversized page blocks a pull request's preview but never a production deploy", () => {
  assert.equal(payloadBudgetBlocksBuild({ VERCEL_ENV: "preview" }), true);
  assert.equal(payloadBudgetBlocksBuild({}), true);
  assert.equal(payloadBudgetBlocksBuild({ VERCEL_ENV: "production" }), false);
});

test("finding no pages fails everywhere except on Vercel, which stores them elsewhere", () => {
  assert.equal(unmeasuredPayloadsBlockBuild({}), true);
  assert.equal(unmeasuredPayloadsBlockBuild({ CI: "true" }), true);
  assert.equal(unmeasuredPayloadsBlockBuild({ VERCEL: "1", VERCEL_ENV: "production" }), false);
});
