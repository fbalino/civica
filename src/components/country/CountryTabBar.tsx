"use client";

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
 * whose they are. It looks like `<SectionNav>` but moves between pages. A long
 * country page always keeps its name and the way to its other two in sight.
 * On the first page its sections follow in the same strip, so a page never has
 * two of them. At its end stand what a reader can do with the country from any
 * of the three: set it beside another, or ask about it.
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
  const trackRef = useRef<HTMLUListElement>(null);
  const { onScroll, attributes } = useHiddenEdges(trackRef);
  const base = `/country/${slug}`;
  const tabs = [
    { href: base, label: "Factbook", active: pathname === base },
    { href: `${base}/civica-data`, label: "Civica Data", active: pathname.startsWith(`${base}/civica-data`) },
    { href: `${base}/constitution`, label: "Constitution", active: pathname.startsWith(`${base}/constitution`) },
  ];

  const landed = useLandedSection(PLACES);
  const section = pathname === base && landed !== TOP ? landed : null;

  // The masthead before the strip has gone: the reader is on the page itself.
  const navRef = useRef<HTMLElement>(null);
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    const masthead = navRef.current?.previousElementSibling;
    if (!masthead) return;
    const watch = new IntersectionObserver(([entry]) => setDocked(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0));
    watch.observe(masthead);
    return () => watch.disconnect();
  }, []);

  // After a long name the page being read can stand outside a phone's strip.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const reading = track.querySelector<HTMLElement>('[aria-current="location"]');
    if (reading) {
      track.scrollTo({ left: reading.offsetLeft - (track.clientWidth - reading.offsetWidth) / 2 });
      return;
    }
    // Between the masthead and the first section, a narrow strip starts on the sections of the page.
    const sections = track.querySelector<HTMLElement>(".section-nav__within");
    if (docked && sections && track.scrollWidth > track.clientWidth) {
      track.scrollTo({ left: sections.offsetLeft - track.offsetLeft });
      return;
    }
    const link = track.querySelector<HTMLElement>("[aria-current]");
    track.scrollTo({ left: link && link.offsetLeft + link.offsetWidth > track.clientWidth ? link.offsetLeft - track.clientWidth / 2 : 0 });
  }, [pathname, section, docked]);

  return (
    <nav ref={navRef} aria-label="Country sections" className="section-nav section-nav--country" {...attributes}>
      <ul ref={trackRef} className="section-nav__track" onScroll={onScroll}>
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
        {pathname === base
          ? COUNTRY_SECTIONS.map(({ id, label }, i) => (
              <li key={id} className={i === 0 ? "section-nav__within" : undefined}>
                <a href={`#${id}`} aria-current={id === section ? "location" : undefined}>
                  {label}
                </a>
              </li>
            ))
          : null}
      </ul>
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
