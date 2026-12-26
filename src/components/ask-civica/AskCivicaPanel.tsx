"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import ReactMarkdown, { type Components } from "react-markdown";

import { IntentLink } from "@/components/IntentLink";
import { Button } from "@/components/editorial/Button";
import { TextField } from "@/components/editorial/Field";
import { Notice } from "@/components/editorial/Notice";
import { createConversation, type AskMessage, type Conversation } from "@/lib/ask-civica/conversation";
import { ASK_CIVICA_QUESTION_MAX, ASK_CIVICA_SCOPE } from "@/lib/ask-civica/scope";
import { joinWords } from "@/lib/charts/words";
import { SITE_URL } from "@/lib/site";
import "./ask-civica.css";

export interface AskCivicaPanelProps {
  slug: string;
  name: string;
  /** What the reader pressed to open it already asks something. */
  asked: { question: string; send: boolean } | null;
  /** It has been sent or written into the field. */
  onTaken: () => void;
}

/** Questions the evidence can answer: see `ASK_CIVICA_SCOPE`. */
const FIRST_QUESTIONS = [
  "What are the capital and the official languages?",
  "How large is the economy, and is it growing?",
  "How high are inflation and unemployment?",
];

/** Reached for on every call: a browser that blocks storage throws on the way to it, and the conversation then lasts as long as the page. */
const kept = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
  removeItem: (key: string) => window.localStorage.removeItem(key),
};

/** One for each country, so an answer still arrives when the panel is closed. */
const conversations = new Map<string, Conversation>();
function conversationAbout(slug: string): Conversation {
  const known = conversations.get(slug);
  if (known) return known;
  const made = createConversation({ slug, kept, send: (...request) => fetch(...request) });
  conversations.set(slug, made);
  return made;
}

/** Links in an answer lead to pages of this site: they open here, and the sheet makes way. */
const MARKDOWN: Components = {
  a: ({ href = "", children }) =>
    href.startsWith(`${SITE_URL}/`) ? (
      <IntentLink href={href.slice(SITE_URL.length)} data-close>
        {children}
      </IntentLink>
    ) : (
      <a href={href} rel="external noreferrer">
        {children}
      </a>
    ),
};

function Message({ role, content }: Pick<AskMessage, "role" | "content">) {
  return (
    <div className="ask-message" data-from={role}>
      <p className="ask-message__who">{role === "user" ? "You" : "Civica AI"}</p>
      {role === "user" ? <p>{content}</p> : <ReactMarkdown components={MARKDOWN}>{content}</ReactMarkdown>}
    </div>
  );
}

/**
 * Asking about one country, inside the sheet of `AskCivica`. The field stays
 * free and keeps the focus while an answer arrives. A finished answer joins
 * the log, which a screen reader then reads out once and whole.
 */
export function AskCivicaPanel({ slug, name, asked, onTaken }: AskCivicaPanelProps) {
  const conversation = conversationAbout(slug);
  const { messages, arriving, failure } = useSyncExternalStore(conversation.subscribe, conversation.getState, conversation.getState);
  const [draft, setDraft] = useState("");
  const [cleared, setCleared] = useState<readonly AskMessage[] | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  /** The reader is at the end of the conversation, so it stays in view as it grows. */
  const following = useRef(true);
  const busy = arriving !== null;

  const ask = (question: string) => {
    if (!conversation.ask(question)) return false;
    following.current = true;
    setCleared(null);
    fieldRef.current?.focus();
    return true;
  };

  // The way in is the field. When the sheet opens with this already loaded, it does the same itself.
  useEffect(() => fieldRef.current?.focus(), []);

  // A question brought along is sent, or waits in the field while another is being answered.
  const [brought, setBrought] = useState<AskCivicaPanelProps["asked"]>(null);
  if (asked && asked !== brought) {
    setBrought(asked);
    if (!asked.send || busy) setDraft(asked.question);
  }
  useEffect(() => {
    if (!asked) return;
    if (asked.send) conversation.ask(asked.question);
    onTaken();
  }, [asked, conversation, onTaken]);

  useEffect(() => {
    const scroller = panelRef.current?.closest<HTMLElement>("[data-scroller]");
    if (!scroller) return;
    const onScroll = () => {
      following.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 48;
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);
  useLayoutEffect(() => {
    const scroller = panelRef.current?.closest<HTMLElement>("[data-scroller]");
    if (scroller && following.current) scroller.scrollTop = scroller.scrollHeight;
  }, [messages, arriving, failure]);

  return (
    <div ref={panelRef} className="ask-panel">
      <p className="ask-panel__scope">
        The assistant answers from a few facts about {name}: {joinWords(Object.values(ASK_CIVICA_SCOPE))}. It treats each question on its own, without remembering earlier ones. Because its answers can be wrong, check anything important against the sources on this page.{" "}
        <IntentLink href="/privacy#ask-civica" data-close>
          What happens to a question
        </IntentLink>
      </p>

      <div role="log" aria-label="Conversation" className="ask-panel__log">
        {messages.map(({ id, role, content }) => (
          <Message key={id} role={role} content={content} />
        ))}
      </div>
      {arriving ? <Message role="ai" content={arriving} /> : null}
      <p role="status" className="ask-panel__state">
        {arriving === "" ? "Looking for an answer" : cleared ? "The conversation was cleared." : null}
      </p>
      {failure ? (
        <Notice tone="warning" live="alert">
          <p>{failure}</p>
          <Button
            variant="secondary"
            onClick={() => {
              following.current = true;
              conversation.askAgain();
              fieldRef.current?.focus();
            }}
          >
            Ask again
          </Button>
        </Notice>
      ) : null}

      {messages.length > 0 ? (
        <p className="ask-panel__kept">
          This conversation is saved only in your browser.{" "}
          <Button
            size="sm"
            variant="text"
            onClick={() => {
              setCleared(messages);
              conversation.clear();
              fieldRef.current?.focus();
            }}
          >
            Clear it
          </Button>
        </p>
      ) : (
        <div className="ask-panel__first">
          {cleared ? (
            <Button
              variant="secondary"
              onClick={() => {
                conversation.restore(cleared);
                setCleared(null);
                fieldRef.current?.focus();
              }}
            >
              Bring it back
            </Button>
          ) : (
            FIRST_QUESTIONS.map((question) => (
              <Button key={question} variant="secondary" onClick={() => ask(question)}>
                {question}
              </Button>
            ))
          )}
        </div>
      )}

      <form
        className="ask-panel__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ask(draft)) setDraft("");
        }}
      >
        <TextField
          ref={fieldRef}
          label="Your question"
          name="question"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={ASK_CIVICA_QUESTION_MAX}
          autoComplete="off"
          enterKeyHint="send"
          data-first-focus
        />
        <Button type="submit" busy={busy}>
          Ask
        </Button>
      </form>
    </div>
  );
}
