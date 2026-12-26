import assert from "node:assert/strict";
import test from "node:test";
import {
  PULSE_CODING_SESSION_COOKIE,
  buildPulseCodingClearCookieHeaders,
  buildPulseCodingCookieHeaders,
} from "./coding-session";

function cookiePathMatches(cookiePath: string, requestPath: string): boolean {
  if (requestPath === cookiePath) return true;
  if (!requestPath.startsWith(cookiePath)) return false;
  return cookiePath.endsWith("/") || requestPath[cookiePath.length] === "/";
}

function extractPath(setCookieHeader: string): string {
  const match = setCookieHeader.match(/;\s*Path=([^;]+)/i);
  assert.ok(match, `Missing Path attribute in Set-Cookie: ${setCookieHeader}`);
  return match[1];
}

test("coding session cookie reaches both the workspace and its API routes and clears the old path", () => {
  const previous = process.env.PULSE_CODING_SESSION_SECRET;
  process.env.PULSE_CODING_SESSION_SECRET = "test-secret-that-is-long-enough";
  try {
    const headers = buildPulseCodingCookieHeaders(
      "11111111-1111-4111-8111-111111111111",
      null,
    );
    const active = headers.find(
      ([, v]) =>
        v.startsWith(`${PULSE_CODING_SESSION_COOKIE}=`) && !/Max-Age=0/.test(v),
    );
    assert.ok(active, "expected an active Set-Cookie header");
    const activePath = extractPath(active[1]);
    assert.equal(activePath, "/");
    for (const target of [
      "/admin/pulse-coding",
      "/admin/pulse-coding/assignments/1",
      "/api/pulse-coding/assignments/1",
      "/api/pulse-coding/adjudications/1",
      "/api/pulse-coding/exports/1",
      "/api/pulse-coding/sign-out",
    ]) {
      assert.equal(
        cookiePathMatches(activePath, target),
        true,
        `expected cookie with Path=${activePath} to reach ${target}`,
      );
    }
    assert.match(active[1], /HttpOnly/);
    assert.match(active[1], /SameSite=Lax/);
    assert.doesNotMatch(active[1], /test-secret/);

    const clearOld = headers.find(
      ([, v]) =>
        v.startsWith(`${PULSE_CODING_SESSION_COOKIE}=;`) &&
        /Max-Age=0/.test(v) &&
        /Path=\/admin\/pulse-coding(?:;|$)/.test(v),
    );
    assert.ok(clearOld, "expected login to clear stale cookie at old path");
  } finally {
    if (previous === undefined) delete process.env.PULSE_CODING_SESSION_SECRET;
    else process.env.PULSE_CODING_SESSION_SECRET = previous;
  }
});

test("coding sign-out clears both the active root path and the legacy workspace path", () => {
  const headers = buildPulseCodingClearCookieHeaders();
  const paths = headers.map(([, value]) => {
    assert.match(value, new RegExp(`^${PULSE_CODING_SESSION_COOKIE}=;`));
    assert.match(value, /Max-Age=0/);
    assert.match(value, /HttpOnly/);
    assert.match(value, /SameSite=Lax/);
    return extractPath(value);
  });
  assert.deepEqual(paths.sort(), ["/", "/admin/pulse-coding"]);
});
