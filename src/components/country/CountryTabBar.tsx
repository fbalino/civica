"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { MessageSquareText } from "lucide-react";
import { useHiddenEdges } from "@/hooks/useHiddenEdges";
import { dispatchCivicaAsk } from "@/lib/shell/events";
import { ClassMark } from "./ClassMark";

/**
 * The three pages of a country, in a strip that stays at the top edge and says
 * whose they are. It looks like `<SectionNav>` but moves between pages. A long
 * country page always keeps its name and the way to its other two in sight.
 */
export function CountryTabBar({ slug, name, mark, ask = false }: {
  slug: string;
  name: string;
  /** The country's class, as in its masthead. Leave it out where no publisher classes the place. */
  mark?: { color: string; round?: boolean };
  /** A button that opens `CivicaAIDrawer`. Only where the page has one. */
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

  // After a long name the page being read can stand outside a phone's strip.
  useEffect(() => {
    const track = trackRef.current;
    const link = track?.querySelector<HTMLElement>("[aria-current]");
    if (track && link && link.offsetLeft + link.offsetWidth > track.clientWidth) track.scrollTo({ left: link.offsetLeft - track.clientWidth / 2 });
  }, [pathname]);

  return (
    <nav aria-label="Country sections" className="section-nav section-nav--country" {...attributes}>
      <ul ref={trackRef} className="section-nav__track" onScroll={onScroll}>
        <li>
          <a href="#main-content" className="section-nav__lead">
            {mark ? <ClassMark color={mark.color} round={mark.round} /> : null}
            <span>{name}</span>
          </a>
        </li>
        {tabs.map(({ href, label, active }) => (
          <li key={href}>
            <Link href={href} aria-current={active ? "page" : undefined}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
      {ask ? (
        <button type="button" className="section-nav__tool" aria-label={`Ask Civica AI about ${name}`} onClick={() => dispatchCivicaAsk("", { autoSend: false })}>
          <MessageSquareText aria-hidden="true" focusable="false" />
          <span>Ask Civica AI</span>
        </button>
      ) : null}
    </nav>
  );
}
