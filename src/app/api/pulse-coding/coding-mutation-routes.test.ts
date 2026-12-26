import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as postAssignment } from "./assignments/[id]/route";
import { POST as postAdjudication } from "./adjudications/[assignmentId]/route";

const TEST_UUID = "11111111-1111-4111-8111-111111111111";

test("POST /api/pulse-coding/assignments/[id] rejects cross-site requests with 403", async () => {
  const request = new NextRequest(
    `https://civicaatlas.org/api/pulse-coding/assignments/${TEST_UUID}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({ action: "save", draft: {} }),
    },
  );
  const response = await postAssignment(request, {
    params: Promise.resolve({ id: TEST_UUID }),
  });
  assert.equal(response.status, 403);
  const body = (await response.json()) as { code?: string };
  assert.equal(body.code, "FORBIDDEN");
});

test("POST /api/pulse-coding/adjudications/[assignmentId] rejects cross-site requests with 403", async () => {
  const request = new NextRequest(
    `https://civicaatlas.org/api/pulse-coding/adjudications/${TEST_UUID}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({}),
    },
  );
  const response = await postAdjudication(request, {
    params: Promise.resolve({ assignmentId: TEST_UUID }),
  });
  assert.equal(response.status, 403);
  const body = (await response.json()) as { code?: string };
  assert.equal(body.code, "FORBIDDEN");
});
