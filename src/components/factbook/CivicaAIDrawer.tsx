"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { CivicaChatMessage } from "@/components/civica-chat/CivicaChatMessage";
import { onCivicaAsk } from "@/lib/shell/events";
import "./civica-ai-drawer.css";

interface Message {
  id: string;
  role: "user" | "ai";
  content: string;
  source?: string;
  timestamp: number;
}

interface CivicaAIDrawerProps {
  countryName: string;
  /** Storage key — e.g. `factbook:nigeria`. Persists conversation in
   *  localStorage so it survives navigation. */
  threadKey: string;
  /** Suggestion prompts shown above the input when the conversation is
   *  active. */
  suggestions?: string[];
  /** Active tab/surface — passed to /api/chat as context. */
  apiTab?: string;
}

const DEFAULT_SUGGESTIONS = [
  "How does the government work?",
  "Recent Pulse events",
  "When's the next election?",
];

// Granola-style chat drawer.
// - Empty & closed: compact floating trigger pill at bottom-right so the
//   initial fold headings (desktop) and hero tiles (mobile) stay clear.
// - Empty & open: floating input bar with dismiss button & Escape close.
// - Active (>=1 message): handle bar on top, conversation, suggestions, input.
// - Minimised: handle bar + input ONLY (body and suggestions hidden).
// Conversation persists across navigation in localStorage under threadKey.
// Streams responses from /api/chat in real time.
export function CivicaAIDrawer({
  countryName,
  threadKey,
  suggestions = DEFAULT_SUGGESTIONS,
  apiTab = "factbook",
}: CivicaAIDrawerProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const countrySlug = threadKey.startsWith("country:")
    ? threadKey.slice("country:".length)
    : "";

  // Hydrate from localStorage on mount.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(`civica.chat.${threadKey}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Message[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          setOpen(true);
        }
      }
    } catch {
      // ignore corrupt storage
    }
  }, [threadKey]);

  // Persist on change.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        `civica.chat.${threadKey}`,
        JSON.stringify(messages)
      );
    } catch {
      // quota errors etc.
    }
  }, [messages, threadKey]);

  // Auto-scroll to bottom on new messages or token chunk.
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [messages]);

  const send = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t || streaming) return;
    setDraft("");
    setOpen(true);
    setCollapsed(false);

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: t,
      timestamp: Date.now(),
    };
    const aiMsgId = crypto.randomUUID();
    const aiSeed: Message = {
      id: aiMsgId,
      role: "ai",
      content: "",
      source: "Civica",
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg, aiSeed]);
    setStreaming(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: t,
          context: {
            countrySlug,
            tab: apiTab,
          },
        }),
      });

      if (!res.ok || !res.body) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? { ...m, content: "Sorry — chat is unavailable right now." }
              : m
          )
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId ? { ...m, content: acc } : m
          )
        );
      }
      if (!acc.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? {
                  ...m,
                  content:
                    "Sorry — Civica didn't return any text. Check the server logs.",
                }
              : m
          )
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "unknown error";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiMsgId ? { ...m, content: `Chat error: ${msg}` } : m
        )
      );
    } finally {
      setStreaming(false);
    }
  }, [apiTab, countrySlug, streaming]);

  useEffect(() => {
    return onCivicaAsk(({ question, autoSend }) => {
      setDraft(question);
      setOpen(true);
      setCollapsed(false);
      if (autoSend !== false) void send(question);
      else requestAnimationFrame(() => inputRef.current?.focus());
    });
  }, [send]);

  const isEmpty = messages.length === 0;
  const showBody = !isEmpty && !collapsed;

  const openDrawer = () => {
    setOpen(true);
    setCollapsed(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const closeEmptyDrawer = () => {
    setOpen(false);
    requestAnimationFrame(() => launcherRef.current?.focus());
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 120);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (isEmpty && !open) {
    return (
      <div
        className="factbook-drawer-launcher-wrap"
        data-scrolled={scrolled ? "true" : "false"}
      >
        <button
          ref={launcherRef}
          type="button"
          className="factbook-drawer-launcher"
          aria-expanded={false}
          aria-label={`Ask Civica AI about ${countryName}`}
          onClick={openDrawer}
        >
          <MessageSquareText
            className="factbook-drawer-launcher__icon"
            aria-hidden="true"
            focusable="false"
          />
          <span>Ask Civica AI</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Civica AI assistant"
      className={[
        "factbook-drawer",
        isEmpty ? "factbook-drawer--input-only" : "",
        collapsed ? "factbook-drawer--collapsed" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        maxHeight: showBody ? "min(560px, 70vh)" : "auto",
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && isEmpty) {
          e.preventDefault();
          closeEmptyDrawer();
        }
      }}
    >
      {/* Handle — shown whenever there are messages, even when collapsed */}
      {!isEmpty && (
        <div className="factbook-drawer__handle">
          <button
            type="button"
            className="factbook-drawer__handle-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-controls="civica-ai-drawer-body"
            aria-label={
              collapsed
                ? "Expand Civica AI conversation"
                : "Minimize Civica AI conversation"
            }
          >
            <span
              aria-hidden
              className={`factbook-drawer__status-dot${
                streaming ? " is-streaming" : ""
              }`}
            />
            <span className="factbook-drawer__brand">Civica AI</span>
            <span className="factbook-drawer__summary">
              {streaming
                ? `Thinking about ${countryName}…`
                : `Conversation about ${countryName} · ${messages.length} message${messages.length === 1 ? "" : "s"}`}
            </span>
            <span aria-hidden>{collapsed ? "▴" : "▾"}</span>
          </button>
          <button
            type="button"
            className="factbook-drawer__icon-btn"
            onClick={() => {
              setMessages([]);
              setCollapsed(false);
              setOpen(false);
            }}
            aria-label="Clear conversation"
          >
            ×
          </button>
        </div>
      )}

      {/* Conversation body + suggestions: hidden in empty + collapsed states */}
      {showBody && (
        <>
          <div
            id="civica-ai-drawer-body"
            ref={bodyRef}
            className="civica-chat-scroll factbook-drawer__body"
          >
            <p className="factbook-drawer-verification">Verify important facts</p>
            {messages.map((m) => (
              <CivicaChatMessage
                key={m.id}
                role={m.role}
                text={m.content}
                variant="drawer"
                isStreaming={streaming}
              />
            ))}
          </div>
          <div className="factbook-drawer__suggestions">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="factbook-drawer__suggestion"
                onClick={() => send(s)}
                disabled={streaming}
              >
                {s}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Input row — ALWAYS visible when drawer is open */}
      <form
        className="factbook-drawer__form"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <input
          ref={inputRef}
          type="text"
          className="factbook-drawer__input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Ask anything about ${countryName}…`}
          aria-label={`Ask anything about ${countryName}`}
          disabled={streaming}
        />
        {isEmpty && (
          <button
            type="button"
            className="factbook-drawer__icon-btn"
            onClick={closeEmptyDrawer}
            aria-label="Close Civica AI"
          >
            ×
          </button>
        )}
        <button
          type="submit"
          className="factbook-drawer__send"
          aria-label="Send"
          disabled={!draft.trim() || streaming}
        >
          ↑
        </button>
      </form>
    </aside>
  );
}
