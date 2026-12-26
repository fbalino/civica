import assert from "node:assert/strict";
import test from "node:test";
import {
  INDEX_COMPOSITE_SUNSET_DATE,
  retiredIndexApiResponse,
} from "./deprecation";
import {
  handleRetiredIndexGet,
  handleRetiredIndexOptions,
} from "./retired-index-route";
import * as countryRoute from "@/app/api/v1/index/[country_slug]/route";
import * as historyRoute from "@/app/api/v1/index/[country_slug]/history/route";
import * as byGovRoute from "@/app/api/v1/index/by-government-type/route";
import * as compareRoute from "@/app/api/v1/index/compare/route";
import * as methodologyRoute from "@/app/api/v1/index/methodology/route";
import * as rankingsRoute from "@/app/api/v1/index/rankings/route";

test("Index API remains deprecated but readable through its announced sunset", () => {
  assert.equal(retiredIndexApiResponse(new Date("2026-07-31T23:59:59Z")), null);
});

test("Index API fails closed after sunset with CORS, no-store, and no research values", async () => {
  const response = retiredIndexApiResponse(new Date("2026-08-01T00:00:00Z"));
  assert.ok(response);
  assert.equal(response.status, 410);
  assert.equal(response.headers.get("Sunset"), INDEX_COMPOSITE_SUNSET_DATE);
  assert.equal(response.headers.get("Deprecation"), "true");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const body = await response.json();
  assert.equal(body.disposition, "source_native_dashboard_only");
  assert.equal(body.successor, "/governance-evidence");
  assert.equal("score" in body, false);
});

test("shared retired Index handler returns 410 with CORS, no-store, and deprecation headers", async () => {
  const res = await handleRetiredIndexGet(
    new Request("https://civicaatlas.org/api/v1/index/rankings"),
    async () => null,
  );
  assert.equal(res.status, 410);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal(res.headers.get("Deprecation"), "true");
  assert.equal(res.headers.get("Sunset"), INDEX_COMPOSITE_SUNSET_DATE);
  const body = await res.json();
  assert.equal(body.disposition, "source_native_dashboard_only");
  assert.equal(body.successor, "/governance-evidence");

  const opt = await handleRetiredIndexOptions();
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(opt.headers.get("Deprecation"), "true");
});

test("all six retired /api/v1/index/* routes expose GET and OPTIONS with CORS and deprecation headers", async () => {
  const routes = [
    ["country", countryRoute],
    ["history", historyRoute],
    ["by-government-type", byGovRoute],
    ["compare", compareRoute],
    ["methodology", methodologyRoute],
    ["rankings", rankingsRoute],
  ] as const;

  for (const [name, mod] of routes) {
    assert.equal(typeof mod.GET, "function", `${name} exports GET`);
    const opt = await mod.OPTIONS();
    assert.equal(opt.status, 204, `${name} OPTIONS status`);
    assert.equal(opt.headers.get("Access-Control-Allow-Origin"), "*");
    assert.equal(opt.headers.get("Deprecation"), "true");
    assert.equal(opt.headers.get("Sunset"), INDEX_COMPOSITE_SUNSET_DATE);
  }
});
