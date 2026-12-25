import assert from "node:assert/strict";
import { test } from "node:test";

import { createConversation, refusalInWords, type AskState, type Conversation } from "./conversation";
import { ASK_CIVICA_INTERRUPTED } from "./scope";

const KEY = "civica.chat.country:uruguay";

function shelf(content: Record<string, string> = {}) {
  return {
    content,
    getItem: (key: string) => content[key] ?? null,
    setItem: (key: string, value: string) => void (content[key] = value),
    removeItem: (key: string) => void delete content[key],
  };
}

/** A reply that arrives in pieces; one that is an error breaks the connection. */
const pieces = (...parts: (string | Error)[]) =>
  new Response(
    new ReadableStream({
      async start(controller) {
        for (const part of parts) {
          await new Promise((resolve) => setTimeout(resolve, 1));
          if (typeof part !== "string") return controller.error(part);
          controller.enqueue(new TextEncoder().encode(part));
        }
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
const json = (body: unknown, status: number) => Response.json(body, { status });

const settled = (conversation: Conversation) =>
  new Promise<AskState>((resolve) => {
    const look = () => conversation.getState().arriving === null && resolve(conversation.getState());
    conversation.subscribe(look);
    look();
  });
const talk = async (reply: () => Promise<Response>, question = "What is the capital?") => {
  const conversation = createConversation({ slug: "uruguay", kept: shelf(), send: reply });
  conversation.ask(question);
  return settled(conversation);
};
const said = ({ messages }: AskState) => messages.map(({ role, content }) => `${role}: ${content}`);

test("a question goes out with nothing but itself and the country", async () => {
  const sent: unknown[] = [];
  const conversation = createConversation({
    slug: "uruguay",
    kept: shelf(),
    send: async (url, init) => {
      sent.push(url, JSON.parse(String(init?.body)));
      return pieces("Monte", "video.");
    },
  });
  assert.equal(conversation.ask("  What is the capital? "), true);
  assert.equal(conversation.ask("And the currency?"), false, "one question at a time");
  assert.deepEqual(said(await settled(conversation)), ["user: What is the capital?", "ai: Montevideo."]);
  assert.deepEqual(sent, ["/api/chat", { message: "What is the capital?", context: { countrySlug: "uruguay" } }]);
});

test("what went wrong is said in words for a reader, never the browser's or a developer's", async () => {
  const cases: [string, () => Promise<Response>, RegExp][] = [
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch")), /did not reach Civica/],
    ["an empty answer", async () => pieces(), /No answer came back/],
    ["the hourly limit", async () => json({ error: "Hourly chat limit reached. Please try again later.", code: "RATE_LIMITED" }, 429), /^Hourly chat limit reached\. Please try again later\.$/],
    ["the limiter itself is down", async () => json({ error: "Request protection is temporarily unavailable.", code: "RATE_LIMIT_UNAVAILABLE" }, 503), /^Ask Civica is temporarily unavailable/],
    ["a body the route rejects", async () => json({ error: "Invalid request body.", code: "INVALID_REQUEST_BODY" }, 422), /Put it another way/],
    ["a question over the size limit", async () => json({ error: "Request body is too large.", code: "REQUEST_BODY_TOO_LARGE" }, 413), /too long/],
    ["the route's own sentence", async () => new Response("The selected country context is unavailable. Please reopen the country profile and try again.", { status: 422 }), /Please reopen the country profile/],
    ["the host's error page", async () => new Response("<html>504 GATEWAY_TIMEOUT</html>", { status: 504, headers: { "Content-Type": "text/html" } }), /^Ask Civica is temporarily unavailable/],
  ];
  for (const [name, reply, words] of cases) {
    const state = await talk(reply);
    assert.match(state.failure ?? "", words, name);
    assert.deepEqual(said(state), ["user: What is the capital?"], `${name}: a failure is no answer`);
    assert.doesNotMatch(state.failure ?? "", /server log|fetch|error|request body|GATEWAY/i, name);
  }
});

test("a refusal that is not what its type promises still gets words", async () => {
  assert.match(await refusalInWords(new Response("{", { status: 500, headers: { "Content-Type": "application/json" } })), /temporarily unavailable/);
});

test("an answer that breaks off is kept as far as it came, and asking again replaces it", async () => {
  let turn = 0;
  const conversation = createConversation({
    slug: "uruguay",
    kept: shelf(),
    send: async () => (turn++ === 0 ? pieces("The capital is", new Error("gone")) : pieces("The capital is Montevideo.")),
  });
  conversation.ask("What is the capital?");
  const broken = await settled(conversation);
  assert.match(broken.failure ?? "", /broke before the answer was complete/);
  assert.deepEqual(said(broken), ["user: What is the capital?", "ai: The capital is"]);
  conversation.askAgain();
  const whole = await settled(conversation);
  assert.equal(whole.failure, null);
  assert.deepEqual(said(whole), ["user: What is the capital?", "ai: The capital is Montevideo."]);
});

test("the route's sign that the model stopped is a failure, not part of the answer", async () => {
  const nothing = await talk(async () => pieces(ASK_CIVICA_INTERRUPTED));
  assert.match(nothing.failure ?? "", /temporarily unavailable/);
  assert.deepEqual(said(nothing), ["user: What is the capital?"]);
  const some = await talk(async () => pieces("The capital is", ASK_CIVICA_INTERRUPTED));
  assert.deepEqual(said(some), ["user: What is the capital?", "ai: The capital is"]);
});

test("a conversation is kept for its country, can be cleared, and brought back", async () => {
  const kept = shelf();
  const first = createConversation({ slug: "uruguay", kept, send: async () => pieces("Montevideo.") });
  first.ask("What is the capital?");
  await settled(first);
  const later = createConversation({ slug: "uruguay", kept, send: fetch });
  assert.deepEqual(said(later.getState()), ["user: What is the capital?", "ai: Montevideo."]);
  assert.deepEqual(createConversation({ slug: "japan", kept, send: fetch }).getState().messages, []);

  const { messages } = later.getState();
  later.clear();
  assert.equal(KEY in kept.content, false, "cleared from the browser too");
  later.restore(messages);
  assert.equal(JSON.parse(kept.content[KEY]).length, 2);
});

test("clearing while an answer arrives lets nothing of it back in", async () => {
  const conversation = createConversation({ slug: "uruguay", kept: shelf(), send: async () => pieces("Monte", "video.") });
  conversation.ask("What is the capital?");
  await new Promise((resolve) => setTimeout(resolve, 2));
  conversation.clear();
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.deepEqual(conversation.getState(), { messages: [], arriving: null, failure: null });
});

test("what an earlier version stored is read, and what nobody can read is left out", () => {
  const kept = shelf({
    [KEY]: JSON.stringify([
      { id: "1", role: "user", content: "What is the capital?", timestamp: 1 },
      { id: "2", role: "ai", content: "", source: "Civica", timestamp: 2 },
      { id: 3, role: "system", content: "x" },
      null,
    ]),
  });
  const { messages, failure } = createConversation({ slug: "uruguay", kept, send: fetch }).getState();
  assert.deepEqual(messages, [{ id: "1", role: "user", content: "What is the capital?" }]);
  assert.match(failure ?? "", /has not been answered/, "a question left without an answer says so");
  assert.deepEqual(createConversation({ slug: "uruguay", kept: shelf({ [KEY]: "not json" }), send: fetch }).getState().messages, []);
});

test("a browser that keeps nothing still holds the conversation while the page is open", async () => {
  const closed = () => {
    throw new Error("denied");
  };
  const conversation = createConversation({ slug: "uruguay", kept: { getItem: closed, setItem: closed, removeItem: closed }, send: async () => pieces("Montevideo.") });
  conversation.ask("What is the capital?");
  assert.equal((await settled(conversation)).messages.length, 2);
});
