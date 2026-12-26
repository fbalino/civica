"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import "./unfold.css";

const REVEAL = "civica:reveal";

/**
 * Opens whatever hides an element, so that a search result or a link can be
 * scrolled to: every fold around it, its own when it is a folded theme, and
 * the rest of a value that is cut short. Everything is open when it returns.
 */
export function reveal(element: Element) {
  const own = element.querySelector(element.matches("[data-fact]") ? "[data-unfolds]" : ':scope > .unfold[data-when="always"]');
  (own ?? element).dispatchEvent(new CustomEvent(REVEAL, { bubbles: true }));
}

function useUnfold() {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const root = ref.current;
    const show = () => flushSync(() => setOpen(true));
    root?.addEventListener(REVEAL, show);
    return () => root?.removeEventListener(REVEAL, show);
  }, []);
  return { ref, open, toggle: () => setOpen(!open) };
}

/**
 * Text that keeps two lines until a reader asks for the rest. Where two lines
 * hold all of it there is nothing to ask for, so no button. Without scripts
 * and on paper it is whole.
 */
export function LongText({ children, name }: { children: ReactNode; /** What the text is about, for the button's name. */ name: string }) {
  const { ref, open, toggle } = useUnfold();
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  // Measured in the commit that draws the text, and written straight onto the
  // element: a link further down the page scrolls in that same commit, and
  // Safari holds no place when a button above it goes away afterwards.
  useLayoutEffect(() => {
    const whole = ref.current;
    const text = body.current;
    if (!whole || !text || open) return;
    const measure = () => whole.toggleAttribute("data-fits", text.scrollHeight <= text.clientHeight + 1);
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(text);
    return () => {
      sizes.disconnect();
      whole.removeAttribute("data-fits");
    };
  }, [ref, open]);
  return (
    <div ref={ref} className="long-text" data-unfolds="" data-open={open ? "" : undefined}>
      <div ref={body} id={id} className="long-text__body">{children}</div>
      <button type="button" className="long-text__more" aria-expanded={open} aria-controls={id} aria-label={`${open ? "Show less" : "Show all"}: ${name}`} onClick={toggle}>
        {open ? "Show less" : "Show all"}
      </button>
    </div>
  );
}

/**
 * Part of a page that opens on request, under a button that says what is in it.
 * `when="narrow"` folds it only on phones and tablets, where one column makes a
 * long page twice as long, and `when="phone"` only on phones. Without scripts
 * and on paper it is open.
 */
export function Unfold({ when = "always", heading, name, closedLabel, openLabel = closedLabel, about, children }: {
  when?: "always" | "narrow" | "phone";
  /** The heading level of the part, when the button is its heading. */
  heading?: 4 | 5;
  /** That heading alone, without the count beside it, for a search. */
  name?: string;
  closedLabel: ReactNode;
  openLabel?: ReactNode;
  /** A line about the contents, shown while it is closed. */
  about?: ReactNode;
  children: ReactNode;
}) {
  const { ref, open, toggle } = useUnfold();
  const id = useId();
  const Heading = heading ? (`h${heading}` as const) : null;
  const button = (
    <button type="button" className="unfold__button" aria-expanded={open} aria-controls={id} onClick={toggle}>
      {open ? openLabel : closedLabel}
    </button>
  );
  return (
    <div ref={ref} className="unfold" data-when={when} data-open={open ? "" : undefined}>
      {Heading ? <Heading data-name={name}>{button}</Heading> : button}
      {about ? <p className="unfold__about">{about}</p> : null}
      <div id={id} className="unfold__body">{children}</div>
    </div>
  );
}
