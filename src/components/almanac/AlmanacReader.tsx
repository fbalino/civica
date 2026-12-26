"use client";

import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { SearchField } from "@/components/editorial/SearchField";
import { Sheet } from "@/components/editorial/Sheet";
import { findFacts, type FactPlace } from "@/lib/almanac/find";
import { safeHashId } from "@/lib/ui/hash";
import { ThumbIndex, type ThumbSubject } from "./ThumbIndex";
import { reveal } from "./Unfold";

const FOUND = "found";

const FACT = "[data-fact]";
const words = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, " ").trim() ?? "";

/** Every value and heading of the almanac, read from the page itself, so nothing is sent twice. */
function readPage(root: HTMLElement, subjects: readonly ThumbSubject[]): (FactPlace & { element: HTMLElement })[] {
  return subjects.flatMap(({ id }) => {
    const section = root.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!section) return [];
    const facts = [...section.querySelectorAll<HTMLElement>(FACT)];
    const headings = [...section.querySelectorAll<HTMLElement>("h3, h4")];
    return [
      ...headings.map((element) => ({ element, subject: id, at: 0, name: element.dataset.name ?? words(element), text: "", heading: true })),
      ...facts.map((element, i) => {
        const row = element.closest("[data-row]");
        // A cell of a table is named by its row; anything else by its own label or the one of its row.
        const own = words(element.closest("tr")?.querySelector("th") ?? element.closest("[data-item]")?.querySelector("[data-name]") ?? element.querySelector("[data-name]"));
        const rowName = words(row?.querySelector("[data-label]"));
        return {
          element,
          subject: id,
          at: (i + 0.5) / facts.length,
          name: own || rowName,
          // The Factbook's own name for the field is in the anchor, for readers who know it.
          text: `${rowName} ${element.id.replace(/^[a-z]+--/, "").replace(/-/g, " ")} ${words(element)}`,
          heading: false,
        };
      }),
    ];
  });
}

/** Marks the words themselves, where the browser can paint them without touching the page. */
function paint(elements: readonly HTMLElement[], term: string) {
  if (!("highlights" in CSS)) return;
  CSS.highlights.delete(FOUND);
  if (!term) return;
  const ranges = elements.flatMap((element) => {
    const found: Range[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.nodeValue ?? "").toLowerCase();
      for (let from = text.indexOf(term); from >= 0; from = text.indexOf(term, from + term.length)) {
        const range = new Range();
        range.setStart(node, from);
        range.setEnd(node, from + term.length);
        found.push(range);
      }
    }
    return found;
  });
  CSS.highlights.set(FOUND, new Highlight(...ranges));
}

/**
 * The tools around an almanac: finding a fact, moving between subjects, and
 * the index in the margin. The facts themselves are its children, complete in
 * the server's page.
 */
export function AlmanacReader({ subjects, count, children }: { subjects: readonly ThumbSubject[]; count: number; children: ReactNode }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const placesRef = useRef<ReturnType<typeof readPage>>([]);
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<ReturnType<typeof readPage>>([]);
  const [now, setNow] = useState(-1);
  const [current, setCurrent] = useState(subjects[0]?.id);
  const [choosing, setChoosing] = useState(false);
  const seeking = term.trim().length > 0;

  const go = useCallback((element: HTMLElement) => {
    reveal(element);
    const box = element.getBoundingClientRect();
    const far = Math.abs(box.top) > window.innerHeight * 1.5;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({ block: box.height > window.innerHeight / 2 ? "start" : "center", behavior: far || calm ? "instant" : "smooth" });
  }, []);

  // Links into a folded part, on arrival and from inside the page.
  const follow = useEffectEvent(() => {
    const id = safeHashId(window.location.hash);
    const target = id ? document.getElementById(id) : null;
    if (!target || !bodyRef.current?.contains(target)) return;
    reveal(target);
    target.scrollIntoView();
  });
  useEffect(() => {
    // After this render: opening a fold is a render of its own.
    const arrival = requestAnimationFrame(follow);
    window.addEventListener("hashchange", follow);
    return () => {
      cancelAnimationFrame(arrival);
      window.removeEventListener("hashchange", follow);
      paint([], "");
    };
  }, []);

  const find = (value: string) => {
    setTerm(value);
    setNow(-1);
    if (placesRef.current.length === 0 && bodyRef.current) placesRef.current = readPage(bodyRef.current, subjects);
    setHits(findFacts(placesRef.current, value));
  };

  useEffect(() => {
    for (const [i, { element }] of hits.entries()) element.dataset.hit = i === now ? "now" : "";
    paint(hits.map(({ element }) => element), term.trim().toLowerCase());
    return () => {
      for (const { element } of hits) delete element.dataset.hit;
    };
  }, [hits, now, term]);

  const step = (by: number) => {
    if (hits.length === 0) return;
    const next = now < 0 && by < 0 ? hits.length - 1 : (now + by + hits.length) % hits.length;
    setNow(next);
    go(hits[next].element);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      step(event.shiftKey ? -1 : 1);
    } else if (event.key === "Escape" && term) {
      event.preventDefault();
      find("");
    }
  };

  const visit = (id: string) => {
    const target = document.getElementById(id);
    if (target) reveal(target);
  };

  const matches = useMemo(() => hits.map(({ subject, at }) => ({ subject, at })), [hits]);
  const facts = hits.filter(({ heading }) => !heading).length;
  const found = new Set(hits.map(({ subject }) => subject)).size;
  const say = !seeking
    ? `${count} ${count === 1 ? "fact" : "facts"} in ${subjects.length} ${subjects.length === 1 ? "subject" : "subjects"}`
    : term.trim().length === 1
      ? "Type one more letter"
      : hits.length === 0
        ? "No fact matches. Try another word."
        : `${now >= 0 ? `${now + 1} of ${hits.length}` : `${facts} ${facts === 1 ? "fact" : "facts"}`} in ${found} ${found === 1 ? "subject" : "subjects"}`;
  const reading = subjects.find(({ id }) => id === current) ?? subjects[0];

  return (
    <div className="almanac">
      <div className="almanac-tools" data-seeking={seeking ? "" : undefined}>
        <button type="button" className="almanac-tools__subject" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
          <span className="sr-only">Subject: </span>
          <span>{reading?.label}</span>
          <ChevronDown aria-hidden />
        </button>
        <SearchField label="Find a fact" placeholder="Find a fact" value={term} onChange={(event) => find(event.target.value)} onKeyDown={onKeyDown} enterKeyHint="search" />
        {hits.length > 0 ? (
          <div className="almanac-tools__steps">
            <button type="button" className="icon-button" aria-label="Previous match" onClick={() => step(-1)}><ArrowUp aria-hidden /></button>
            <button type="button" className="icon-button" aria-label="Next match" onClick={() => step(1)}><ArrowDown aria-hidden /></button>
          </div>
        ) : null}
        <p className="almanac-tools__count" role="status">{say}</p>
      </div>
      <div className="thumb-indexed">
        <ThumbIndex label="Almanac subjects" unit={["fact", "facts"]} markLabel="Sources differ" subjects={subjects} matches={matches} onReach={setCurrent} onVisit={visit} />
        <div ref={bodyRef}>{children}</div>
      </div>
      <Sheet label="Subjects" open={choosing} onClose={() => setChoosing(false)}>
        <ol className="almanac-subjects">
          {subjects.map(({ id, label, count: size, themes }) => (
            <li key={id}>
              <a href={`#${id}`} aria-current={id === current ? "location" : undefined} onClick={() => setChoosing(false)}>
                <span>{label}</span>
                <span>{size}</span>
              </a>
              {id === current && themes.length > 1 ? (
                <ol>
                  {themes.map((theme) => (
                    <li key={theme.id}>
                      <a href={`#${theme.id}`} onClick={() => setChoosing(false)}>{theme.label}</a>
                    </li>
                  ))}
                </ol>
              ) : null}
            </li>
          ))}
        </ol>
      </Sheet>
    </div>
  );
}
