/**
 * The server cannot know a reader's reduced-motion preference, so the first
 * client render must produce the same markup whether or not it is on. A
 * different element tree breaks hydration and renumbers every `useId()` below
 * it, which is how the search box lost its link to its results.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement, useId, type ElementType } from "react";
import { renderToString } from "react-dom/server";

let prefersReduced = false;
const listeners: Array<() => void> = [];

// Motion reads the preference through matchMedia when a window exists at
// import time, and keeps it current through the change listener.
Object.assign(globalThis, {
  window: {
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({
      get matches() {
        return prefersReduced;
      },
      addEventListener(_: string, listener: () => void) {
        listeners.push(listener);
      },
    }),
  },
});

function Id() {
  return createElement("i", { id: useId() });
}

test("reveal primitives render identical first markup with reduced motion on", async () => {
  const { useReducedMotion } = await import("motion/react");
  const { Reveal, Stagger, StaggerItem, HeroReveal, HeroRevealItem } =
    await import("./Reveal");

  const group = (Outer: ElementType, Inner: ElementType) =>
    createElement(
      Outer,
      { as: "section", className: "c" },
      createElement(Inner, { as: "p" }, createElement(Id)),
    );
  const observed: Array<boolean | null> = [];
  function Page() {
    observed.push(useReducedMotion());
    return createElement(
      "main",
      null,
      createElement(Reveal, { as: "li" }, createElement(Id)),
      group(Stagger, StaggerItem),
      group(HeroReveal, HeroRevealItem),
    );
  }

  const normal = renderToString(createElement(Page));
  assert.equal(observed.at(-1), false);

  prefersReduced = true;
  for (const listener of listeners) listener();
  const reduced = renderToString(createElement(Page));
  assert.equal(observed.at(-1), true, "the preference must reach the components");

  assert.equal(reduced, normal);
  assert.doesNotMatch(normal, /opacity:\s*0/, "nothing starts hidden");
});
