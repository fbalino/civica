import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { codingParticipantFor } from "@/lib/api/pulse-coding-access";
import type { PulseCodingSession } from "@/lib/pulse/v2/coding-session";

const ID = "11111111-1111-4111-8111-111111111111";
const HERE = { origin: "https://civicaatlas.org", "sec-fetch-site": "same-origin" };
const ELSEWHERE = { origin: "https://evil.example", "sec-fetch-site": "cross-site" };
const post = (headers: Record<string, string>) =>
  new NextRequest(`https://civicaatlas.org/api/pulse-coding/assignments/${ID}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: "{}" });

const coder = { kind: "participant", participantId: ID, studyId: ID, studySlug: "study", pseudonym: "C1", role: "coder", actorType: "qualified_human", useStatus: "dry_run_not_gold" } as unknown as PulseCodingSession;
const status = (outcome: ReturnType<typeof codingParticipantFor>) => (outcome.ok ? 200 : outcome.response.status);

// e2e/qa-005-route-authorization.spec.ts asks the running routes the same.
test("nobody signed in is refused with 401, from this site and from another", () => {
  for (const headers of [HERE, ELSEWHERE]) assert.equal(status(codingParticipantFor(null, post(headers))), 401);
});

test("a signed-in participant is refused with 403 when another site started the request", () => {
  assert.equal(status(codingParticipantFor(coder, post(ELSEWHERE))), 403);
  assert.equal(status(codingParticipantFor(coder, post(HERE))), 200);
});

test("only the role an action needs may do it, and an owner is no participant", () => {
  assert.equal(status(codingParticipantFor(coder, post(HERE), "adjudicator")), 401);
  assert.equal(status(codingParticipantFor({ ...coder, role: "adjudicator" } as PulseCodingSession, post(HERE), "adjudicator")), 200);
  assert.equal(status(codingParticipantFor({ ...coder, kind: "admin" } as unknown as PulseCodingSession, post(HERE))), 401);
});
