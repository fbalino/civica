"use client";

import { BrandMark } from "@/components/BrandMark";
import { IntentLink } from "@/components/IntentLink";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { useLandedSection } from "@/hooks/useLandedSection";
import { useHiddenEdges } from "@/hooks/useHiddenEdges";
import { COUNTRY_SECTIONS } from "@/lib/country/sections";
import { dispatchCivicaAsk } from "@/lib/shell/events";
import { ClassMark } from "./ClassMark";

/** The page itself comes first: above its first section, the reader is in none. */
const TOP = "main-content";
const PLACES = [TOP, ...COUNTRY_SECTIONS.map(({ id }) => id)];

/**
 * The three pages of a country, in a strip that stays at the top edge and says
 * whose they are. It looks like `<SectionNav>` but moves between pages. The name
 * and the three pages never leave it, at any width; the mark that leads home joins them where there is a margin. On the first page its
 * sections follow in the same strip, and they alone slide when there is no room:
 * beside the pages on a wide window, in a line under them on a narrow one. At
 * its end stands what a reader can do with the country from any of the three:
 * set it beside another, or ask about it.
 */
export function CountryTabBar({ slug, name, mark, ask = false }: {
  slug: string;
  name: string;
  /** The country's class, as in its masthead. Leave it out where no publisher classes the place. */
  mark?: { color: string; round?: boolean };
  /** A button that opens `AskCivica`. Only where the page has one. */
  ask?: boolean;
}) {
  const pathname = usePathname();
  const base = `/country/${slug}`;
  const tabs = [
    { href: base, label: "Factbook", active: pathname === base },
    { href: `${base}/civica-data`, label: "Among all states", active: pathname.startsWith(`${base}/civica-data`) },
    { href: `${base}/constitution`, label: "Constitution", active: pathname.startsWith(`${base}/constitution`) },
  ];

  const landed = useLandedSection(PLACES);
  const section = pathname === base && landed !== TOP ? landed : null;

  // The masthead before the strip has gone: the reader is on the page itself.
  const navRef = useRef<HTMLElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const masthead = navRef.current?.previousElementSibling;
    if (!masthead) return;
    const watch = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0));
    watch.observe(masthead);
    return () => watch.disconnect();
  }, []);

  return (
    <nav ref={navRef} aria-label="Country sections" className="section-nav section-nav--country" data-stuck={stuck ? "" : undefined}>
      <IntentLink href="/" className="section-nav__home" aria-label="Civica Atlas home">
        <BrandMark />
      </IntentLink>
      <ul className="section-nav__pages">
        <li>
          <a href="#main-content" className="section-nav__lead">
            {mark ? <ClassMark color={mark.color} round={mark.round} /> : null}
            <span>{name}</span>
          </a>
        </li>
        {tabs.map(({ href, label, active }) => (
          <li key={href}>
            <IntentLink href={href} aria-current={active ? "page" : undefined}>
              {label}
            </IntentLink>
          </li>
        ))}
      </ul>
      {pathname === base ? <Sections current={section} /> : null}
      <div className="section-nav__tools">
        <IntentLink href={`/compare?c=${encodeURIComponent(slug)}`} className="section-nav__tool" aria-label={`Compare ${name} with another country`}>
          Compare
        </IntentLink>
        {ask ? (
          <button type="button" className="section-nav__tool" aria-haspopup="dialog" aria-label={`Ask Civica AI about ${name}`} onClick={() => dispatchCivicaAsk("", { autoSend: false })}>
            <MessageSquareText aria-hidden="true" focusable="false" />
            <span>Ask Civica AI</span>
          </button>
        ) : null}
      </div>
    </nav>
  );
}

/** The sections of the first page, sliding along with the reader. */
function Sections({ current }: { current: string | null }) {
  const trackRef = useRef<HTMLUListElement>(null);
  const { onScroll, attributes } = useHiddenEdges(trackRef);
  useEffect(() => {
    const track = trackRef.current;
    const link = track?.querySelector<HTMLElement>("[aria-current]");
    track?.scrollTo({ left: link ? link.offsetLeft - track.offsetLeft - (track.clientWidth - link.offsetWidth) / 2 : 0 });
  }, [current]);
  return (
    <ul ref={trackRef} className="section-nav__track" aria-label="On this page" onScroll={onScroll} {...attributes}>
      {COUNTRY_SECTIONS.map(({ id, label }) => (
        <li key={id}>
          <a href={`#${id}`} aria-current={id === current ? "location" : undefined}>
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}
