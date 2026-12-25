"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

import { useInteractive } from "@/components/charts/interactive";
import "./thumb-index.css";

export interface ThumbTheme {
  id: string;
  label: string;
  /** Its place inside the subject, from 0 to 1. */
  at: number;
}

export interface ThumbSubject {
  /** The subject's element on the page. */
  id: string;
  label: string;
  /** For its tab, when the whole name is too long to stand on one. */
  short?: string;
  /** How much it holds: the length of its tab. Nothing gives a bare stub. */
  count: number;
  themes: readonly ThumbTheme[];
  /** Places worth a dot, from 0 to 1. */
  marks?: readonly number[];
}

export interface ThumbIndexProps {
  /** Names the landmark: "Almanac subjects". */
  label: string;
  subjects: readonly ThumbSubject[];
  /**
   * What is counted, one and many: ["fact", "facts"]. Leave it out for subjects
   * that hold different things: each tab is then as long as its name, and no
   * count is printed.
   */
  unit?: readonly [one: string, many: string];
  /** What a dot means, for the key: "Sources differ". */
  markLabel?: string;
  /** Results of a search, as places in the index. While there are any, everything else steps back. */
  matches?: readonly { subject: string; at: number }[];
  /** Told when the reader moves into another subject. */
  onReach?: (subject: string) => void;
  /** Told before the page goes to a subject or theme, to open what is folded. */
  onVisit?: (id: string) => void;
}

/** A pointer passing on its way to the scrollbar does not open the list. */
const REST_MS = 200;
const TURN_MS = 160;
const LEAVE_MS = 260;
const DRAG_PX = 3;

/** The line of the window a reader is taken to be at. */
const readingLine = () => Math.min(window.innerHeight * 0.3, 260);
/** Room around a name on a tab, in letters. */
const NAME_ENDS = 2;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/**
 * Subjects cut into the edge of the page, like the tabs of a dictionary. Each
 * tab is as long as its subject; the dark one names where the reader is. At
 * rest, on focus, or on a press it opens into the list of links it is drawn
 * from, and dragging along it scrubs through the page. Without scripts the
 * list simply stands on the page.
 *
 * Put it first inside a `.thumb-indexed` container, in front of the content.
 */
export function ThumbIndex({ label, subjects, unit, markLabel, matches = [], onReach, onVisit }: ThumbIndexProps) {
  const navRef = useRef<HTMLElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLSpanElement>(null);
  const hereRef = useRef<HTMLSpanElement>(null);
  const scrubRef = useRef<HTMLSpanElement>(null);
  const timers = useRef<{ rest?: number; turn?: number; leave?: number }>({});
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  const [current, setCurrent] = useState(0);
  const [theme, setTheme] = useState<string | null>(null);
  const [open, setOpen] = useState<{ subject: number; y: number | null } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [stop, setStop] = useState<string | null>(null);
  // One tab stop with arrow keys once scripts run; before that, plain links.
  const interactive = useInteractive();

  const segments = () => [...(stripRef.current?.querySelectorAll<HTMLElement>("[data-segment]") ?? [])];
  const sectionOf = (id: string) => document.getElementById(id);

  /* ── Where the reader is ── */
  const follow = useEffectEvent(() => {
    const strip = stripRef.current;
    if (!strip || !tabRef.current || !hereRef.current) return;
    const line = readingLine();
    const boxes = subjects.map(({ id }) => sectionOf(id)?.getBoundingClientRect());
    const reached = Math.max(0, boxes.findLastIndex((box) => box !== undefined && box.top <= line));
    const box = boxes[reached];
    const segment = segments()[reached];
    if (!box || !segment) return;
    const place = segment.offsetTop + clamp((line - box.top) / box.height, 0, 1) * segment.offsetHeight;
    const tab = tabRef.current.offsetHeight;
    hereRef.current.style.translate = `0 ${Math.round(place)}px`;
    const from = Math.round(clamp(place - tab / 2, 0, strip.offsetHeight - tab));
    tabRef.current.style.translate = `0 ${from}px`;
    // A name half under the dark tab reads as a mistake.
    for (const each of segments()) {
      const name = each.querySelector<HTMLElement>(".thumb-index__name > span");
      const top = each.offsetTop + each.clientTop;
      each.toggleAttribute("data-covered", name !== null && top < from + tab && top + name.offsetHeight + 16 > from);
    }
    if (reached !== current) {
      setCurrent(reached);
      onReach?.(subjects[reached].id);
    }
    setTheme(subjects[reached].themes.findLast(({ id }) => {
      const top = sectionOf(id)?.getBoundingClientRect();
      return top !== undefined && top.height > 0 && top.top <= line + 40;
    })?.id ?? null);
  });

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(follow);
    };
    follow();
    const nav = navRef.current;
    const observer = new ResizeObserver(update);
    if (nav) observer.observe(nav);
    if (nav?.parentElement) observer.observe(nav.parentElement);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, []);

  // The dark tab changes length with its name.
  useLayoutEffect(() => {
    follow();
  }, [current]);

  /* ── The list beside the strip ── */
  useLayoutEffect(() => {
    const [nav, panel, strip] = [navRef.current, panelRef.current, stripRef.current];
    if (!open || !nav || !panel || !strip) return;
    const row = panel.querySelector<HTMLElement>(`[data-subject="${open.subject}"]`);
    const segment = segments()[open.subject];
    if (!row || !segment) return;
    const top = nav.getBoundingClientRect().top;
    const aim = (open.y ?? strip.getBoundingClientRect().top + segment.offsetTop + segment.offsetHeight / 2) - top;
    const docked = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const shift = clamp(aim - row.offsetTop - row.offsetHeight / 2, docked - top, window.innerHeight - 8 - panel.offsetHeight - top);
    panel.style.translate = `0 ${Math.round(shift)}px`;
  }, [open]);

  const segmentAt = (y: number) => {
    const from = y - (stripRef.current?.getBoundingClientRect().top ?? 0);
    const found = segments().findIndex((segment) => from < segment.offsetTop + segment.offsetHeight + 1);
    return found < 0 ? subjects.length - 1 : found;
  };
  const show = (subject: number, y: number | null = null) => {
    window.clearTimeout(timers.current.leave);
    setOpen({ subject, y });
  };
  const close = useCallback(() => {
    for (const timer of Object.values(timers.current)) window.clearTimeout(timer);
    setOpen(null);
  }, []);
  useEffect(() => close, [close]);

  const visit = (id: string, byKey: boolean) => {
    onVisit?.(id);
    const target = sectionOf(id);
    if (!target) return;
    history.replaceState(history.state, "", `#${id}`);
    target.scrollIntoView();
    if (byKey) {
      const heading = target.querySelector<HTMLElement>("h2, h3, h4");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      close();
    } else {
      timers.current.leave = window.setTimeout(close, 2 * LEAVE_MS);
    }
  };

  /* ── Pointer ── */
  const onStripMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || drag.current) return;
    const { clientY: y } = event;
    if (open) return show(segmentAt(y), y);
    window.clearTimeout(timers.current.rest);
    timers.current.rest = window.setTimeout(() => show(segmentAt(y), y), REST_MS);
  };
  const onLeave = (event: PointerEvent) => {
    window.clearTimeout(timers.current.rest);
    window.clearTimeout(timers.current.turn);
    if (event.pointerType === "mouse" && !navRef.current?.querySelector(":focus-visible")) timers.current.leave = window.setTimeout(close, LEAVE_MS);
  };
  /** Inside the list a subject shows its themes when the pointer stays on it; its own row does not move. */
  const onRowEnter = (subject: number) => (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse" || !open) return;
    const box = event.currentTarget.getBoundingClientRect();
    window.clearTimeout(timers.current.turn);
    timers.current.turn = window.setTimeout(() => show(subject, box.top + box.height / 2), TURN_MS);
  };

  const scrub = (y: number) => {
    const [strip, words] = [stripRef.current, scrubRef.current];
    if (!strip || !words) return;
    const index = segmentAt(y);
    const segment = segments()[index];
    const box = sectionOf(subjects[index].id)?.getBoundingClientRect();
    if (!box) return;
    const top = strip.getBoundingClientRect().top;
    const share = clamp((y - top - segment.offsetTop) / segment.offsetHeight, 0, 1);
    window.scrollTo({ top: box.top + window.scrollY + share * box.height - readingLine(), behavior: "instant" });
    const inside = subjects[index].themes.findLast(({ at }) => at <= share);
    words.textContent = inside ? `${subjects[index].label}: ${inside.label}` : subjects[index].label;
    words.style.translate = `0 ${Math.round(clamp(y - top, 0, strip.offsetHeight))}px`;
  };
  const onDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    window.clearTimeout(timers.current.rest);
    drag.current = { y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onDrag = (event: PointerEvent) => {
    onStripMove(event);
    if (!drag.current) return;
    if (!drag.current.moved) {
      if (Math.abs(event.clientY - drag.current.y) < DRAG_PX) return;
      drag.current.moved = true;
      close();
      setScrubbing(true);
    }
    scrub(event.clientY);
  };
  const onUp = (event: PointerEvent) => {
    if (!drag.current) return;
    const { moved } = drag.current;
    drag.current = null;
    setScrubbing(false);
    if (!moved && event.type === "pointerup") visit(subjects[segmentAt(event.clientY)].id, false);
  };

  /* ── Keyboard: one tab stop; up and down move, right goes into the themes, left comes back ── */
  const stopId = stop ?? subjects[current]?.id;
  const reach = (id: string, subject: number) => {
    setStop(id);
    show(subject);
    panelRef.current?.querySelector<HTMLElement>(`a[href="#${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") return close();
    const id = decodeURIComponent((event.target as HTMLAnchorElement).hash?.slice(1) ?? "");
    const subject = subjects.findIndex((each) => each.id === id || each.themes.some((inner) => inner.id === id));
    if (subject < 0) return;
    const onSubject = subjects[subject].id === id;
    const row = onSubject ? subjects : subjects[subject].themes;
    const index = row.findIndex((each) => each.id === id);
    const to = {
      ArrowDown: row[(index + 1) % row.length],
      ArrowUp: row[(index - 1 + row.length) % row.length],
      Home: row[0],
      End: row[row.length - 1],
      ArrowRight: onSubject ? subjects[subject].themes[0] : undefined,
      ArrowLeft: onSubject ? undefined : subjects[subject],
    }[event.key];
    if (!to) return;
    event.preventDefault();
    reach(to.id, onSubject && event.key !== "ArrowRight" ? subjects.findIndex((each) => each.id === to.id) : subject);
  };
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const link = event.currentTarget;
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    // A press on the keyboard comes as a click without a pointer.
    visit(decodeURIComponent(link.hash.slice(1)), event.detail === 0);
  };

  const lengthOf = ({ count, label: name, short = name }: ThumbSubject) => (unit || count === 0 ? count : short.length + NAME_ENDS);
  const themed = subjects.some(({ themes }) => themes.length > 1);
  return (
    <nav
      ref={navRef}
      className="thumb-index"
      aria-label={label}
      data-open={open ? "" : undefined}
      data-seeking={matches.length > 0 ? "" : undefined}
      data-scrubbing={scrubbing ? "" : undefined}
      onPointerEnter={() => window.clearTimeout(timers.current.leave)}
      onPointerLeave={onLeave}
      onKeyDown={onKeyDown}
      onFocus={(event) => {
        if (!event.target.matches(":focus-visible")) return;
        const id = decodeURIComponent((event.target as HTMLAnchorElement).hash?.slice(1) ?? "");
        show(Math.max(0, subjects.findIndex((each) => each.id === id || each.themes.some((inner) => inner.id === id))));
      }}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setStop(null);
        close();
      }}
    >
      <div
        ref={stripRef}
        className="thumb-index__strip"
        aria-hidden="true"
        onPointerDown={onDown}
        onPointerMove={onDrag}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {subjects.map((subject, i) => (
          <span
            key={subject.id}
            className="thumb-index__segment"
            data-segment=""
            data-current={i === current ? "" : undefined}
            style={{ "--thumb-count": lengthOf(subject) } as CSSProperties}
          >
            <span className="thumb-index__name">
              <span>{subject.short ?? subject.label}</span>
            </span>
            {subject.themes.slice(1).map(({ id, at }) => <span key={id} className="thumb-index__tick" style={{ top: `${at * 100}%` }} />)}
            {subject.marks?.map((at) => <span key={at} className="thumb-index__mark" style={{ top: `${at * 100}%` }} />)}
            {matches.filter((match) => match.subject === subject.id).map(({ at }, k) => <span key={k} className="thumb-index__match" style={{ top: `${at * 100}%` }} />)}
          </span>
        ))}
        <span ref={tabRef} className="thumb-index__tab">
          <span>{subjects[current]?.short ?? subjects[current]?.label}</span>
        </span>
        <span ref={hereRef} className="thumb-index__here" />
      </div>
      <div ref={panelRef} className="thumb-index__panel">
        <ol>
          {subjects.map((subject, i) => (
            <li key={subject.id} data-subject={i} data-near={open?.subject === i ? "" : undefined}>
              <a
                href={`#${subject.id}`}
                draggable={false}
                onClick={onClick}
                tabIndex={!interactive || subject.id === stopId ? undefined : -1}
                aria-current={i === current ? "location" : undefined}
                onPointerEnter={onRowEnter(i)}
              >
                <span>{subject.label}</span>
                {unit ? <> <span className="thumb-index__count" aria-label={`${subject.count} ${subject.count === 1 ? unit[0] : unit[1]}`}>{subject.count}</span></> : null}
              </a>
              {subject.themes.length > 1 ? (
                <ol>
                  {subject.themes.map(({ id, label: name }) => (
                    <li key={id}>
                      <a href={`#${id}`} draggable={false} onClick={onClick} tabIndex={!interactive || id === stopId ? undefined : -1} aria-current={i === current && id === theme ? "location" : undefined}>
                        {name}
                      </a>
                    </li>
                  ))}
                </ol>
              ) : null}
            </li>
          ))}
        </ol>
        {unit || markLabel || themed ? (
          <p className="thumb-index__key">
            {unit ? <span><i data-key="length" /> Length: how many {unit[1]}</span> : null}
            {markLabel ? <span><i data-key="mark" /> {markLabel}</span> : null}
            {themed ? <span><i data-key="tick" /> A theme starts</span> : null}
          </p>
        ) : null}
      </div>
      <span ref={scrubRef} className="thumb-index__scrub" aria-hidden="true" />
    </nav>
  );
}
