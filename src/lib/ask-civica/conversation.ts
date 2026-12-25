import { ASK_CIVICA_INTERRUPTED } from "./scope";

/** As it is kept in the browser; the names are older than this file. */
export interface AskMessage {
  id: string;
  role: "user" | "ai";
  content: string;
}

export interface AskState {
  messages: readonly AskMessage[];
  /** The answer so far, while one is on its way. */
  arriving: string | null;
  /** Why the last question has no whole answer, in words for the reader. */
  failure: string | null;
}

/** One country's conversation. It goes on while the panel that shows it is closed. */
export interface Conversation {
  getState: () => AskState;
  subscribe: (listener: () => void) => () => void;
  /** False, and nothing happens, while another answer is on its way. */
  ask: (question: string) => boolean;
  /** The last question once more, in place of what came of it. */
  askAgain: () => void;
  clear: () => void;
  /** Puts back what `clear` took away. */
  restore: (messages: readonly AskMessage[]) => void;
}

const UNAVAILABLE = "Ask Civica is temporarily unavailable. Please try again shortly.";
const NOT_SENT = "The question did not reach Civica. Check your connection and try again.";
const CUT_OFF = "The connection broke before the answer was complete.";
const NO_ANSWER = "No answer came back. Please try again.";
const UNANSWERED = "This question has not been answered.";
const TOO_LONG = "The question is too long. Ask it in fewer words.";
const NOT_READ = "Civica could not read the question. Put it another way and try again.";

/**
 * What the server says about a question it did not answer. Its own sentences
 * are passed on where they are written for a reader: plain text, and the limit
 * on how often one may ask. Anything else, such as a host's error page, is not.
 */
export async function refusalInWords(response: Response): Promise<string> {
  const body = await response.text().catch(() => "");
  const type = response.headers.get("content-type") ?? "";
  if (type.startsWith("text/plain") && body.trim() !== "" && body.length <= 300) return body.trim();
  if (type.includes("json")) {
    try {
      const { error, code } = JSON.parse(body) as { error?: unknown; code?: unknown };
      if (code === "RATE_LIMITED" && typeof error === "string") return error;
      if (code === "REQUEST_BODY_TOO_LARGE") return TOO_LONG;
      if (code === "INVALID_REQUEST_BODY" || code === "MALFORMED_REQUEST_BODY") return NOT_READ;
    } catch {
      // Not what the type promised: say it in general.
    }
  }
  return UNAVAILABLE;
}

type Kept = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const isMessage = (value: unknown): value is AskMessage => {
  const { id, role, content } = (value ?? {}) as Partial<AskMessage>;
  return typeof id === "string" && (role === "user" || role === "ai") && typeof content === "string" && content.trim() !== "";
};

function read(kept: Kept, key: string): AskMessage[] {
  try {
    const stored: unknown = JSON.parse(kept.getItem(key) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isMessage).map(({ id, role, content }) => ({ id, role, content })) : [];
  } catch {
    return [];
  }
}

function write(kept: Kept, key: string, messages: readonly AskMessage[]) {
  try {
    if (messages.length > 0) kept.setItem(key, JSON.stringify(messages));
    else kept.removeItem(key);
  } catch {
    // A full or blocked store: the conversation lasts as long as the page.
  }
}

export function createConversation({ slug, kept, send = fetch }: { slug: string; kept: Kept; send?: typeof fetch }): Conversation {
  const key = `civica.chat.country:${slug}`;
  const stored = read(kept, key);
  let state: AskState = { messages: stored, arriving: null, failure: stored.at(-1)?.role === "user" ? UNANSWERED : null };
  let listeners: (() => void)[] = [];
  let request: AbortController | null = null;

  const change = (next: Partial<AskState>) => {
    state = { ...state, ...next };
    if (next.messages) write(kept, key, next.messages);
    for (const listener of listeners) listener();
  };

  async function answer(question: string) {
    const current = new AbortController();
    request = current;
    let text = "";
    const settle = (failure: string | null) => {
      // Cleared in the meantime: nobody waits for this any more.
      if (request !== current) return;
      request = null;
      const answered = text.trim();
      change({
        arriving: null,
        failure,
        messages: answered ? [...state.messages, { id: crypto.randomUUID(), role: "ai", content: answered }] : state.messages,
      });
    };
    try {
      const response = await send("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, context: { countrySlug: slug } }),
        signal: current.signal,
      });
      if (!response.ok) return settle(await refusalInWords(response));
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        if (request !== current) return;
        text += decoder.decode(value, { stream: true });
        change({ arriving: text });
      }
    } catch {
      return settle(text.trim() ? CUT_OFF : NOT_SENT);
    }
    if (text.endsWith(ASK_CIVICA_INTERRUPTED)) {
      text = text.slice(0, -ASK_CIVICA_INTERRUPTED.length);
      return settle(UNAVAILABLE);
    }
    settle(text.trim() ? null : NO_ANSWER);
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners = [...listeners, listener];
      return () => {
        listeners = listeners.filter((other) => other !== listener);
      };
    },
    ask(question) {
      const content = question.trim();
      if (!content || request) return false;
      change({ messages: [...state.messages, { id: crypto.randomUUID(), role: "user", content }], arriving: "", failure: null });
      void answer(content);
      return true;
    },
    askAgain() {
      const at = state.messages.findLastIndex(({ role }) => role === "user");
      if (at < 0 || request) return;
      change({ messages: state.messages.slice(0, at + 1), arriving: "", failure: null });
      void answer(state.messages[at].content);
    },
    clear() {
      const running = request;
      request = null;
      running?.abort();
      change({ messages: [], arriving: null, failure: null });
    },
    restore(messages) {
      change({ messages, failure: messages.at(-1)?.role === "user" ? UNANSWERED : null });
    },
  };
}
