import assert from "node:assert/strict";
import test from "node:test";

import { buildDataUrl, fetchIndicatorValues } from "../sync-us-census";

test("buildDataUrl stays credential-free even when US_CENSUS_API_KEY is set", () => {
  const prev = process.env.US_CENSUS_API_KEY;
  try {
    delete process.env.US_CENSUS_API_KEY;
    assert.equal(
      buildDataUrl("acs/acs1/profile", 2024, ["DP05_0001E"]),
      "https://api.census.gov/data/2024/acs/acs1/profile?get=NAME,DP05_0001E&for=us:1",
    );
    process.env.US_CENSUS_API_KEY = "env-key-123";
    assert.equal(
      buildDataUrl("dec/dp", 2020, ["DP1_0086C"]),
      "https://api.census.gov/data/2020/dec/dp?get=NAME,DP1_0086C&for=us:1",
    );
  } finally {
    if (prev === undefined) delete process.env.US_CENSUS_API_KEY;
    else process.env.US_CENSUS_API_KEY = prev;
  }
});

test("fetchIndicatorValues appends apiKey only on the outgoing fetch request", async () => {
  let requestedUrl = "";
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request) => {
    requestedUrl = String(url);
    return {
      ok: true,
      status: 200,
      statusText: "OK",
      url: requestedUrl,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => [
        ["NAME", "DP05_0001E", "us"],
        ["United States", "340110990", "1"],
      ],
    } as unknown as Response;
  }) as typeof fetch;

  try {
    const cells = await fetchIndicatorValues(
      "acs/acs1/profile",
      2024,
      ["DP05_0001E"],
      "secret key+1",
    );
    assert.deepEqual(cells, [340110990]);
    assert.equal(
      requestedUrl,
      "https://api.census.gov/data/2024/acs/acs1/profile?get=NAME,DP05_0001E&for=us:1&key=secret%20key%2B1",
    );
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("fetchIndicatorValues fails cleanly with an actionable key error instead of HTML JSON parse crash", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    ({
      ok: true,
      status: 200,
      statusText: "OK",
      url: "https://api.census.gov/data/missing_key.html",
      headers: new Headers({ "content-type": "text/html" }),
      json: async () => {
        throw new SyntaxError("Unexpected token '<'");
      },
    }) as unknown as Response) as typeof fetch;

  try {
    await assert.rejects(
      () => fetchIndicatorValues("acs/acs1/profile", 2024, ["DP05_0001E"]),
      /US Census API requires US_CENSUS_API_KEY/,
    );
  } finally {
    globalThis.fetch = prevFetch;
  }
});
