"use client";

import { X } from "lucide-react";
import { IntentLink } from "@/components/IntentLink";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type CSSProperties } from "react";

import { CountryFlag } from "@/components/CountryFlag";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { Button } from "@/components/editorial/Button";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import { needsEdge } from "@/lib/charts/palette";
import { COMPARISON_COLORS, comparePath } from "@/lib/compare/compared";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";

export interface SelectedCountryCard {
  slug: string;
  name: string;
  iso2: string | null;
  status: JurisdictionStatusPresentation;
}

const ASK = ["Choose a first country", "Choose a second country", "Add a third, if you like"] as const;

/**
 * The countries of the comparison, each under the color it keeps down the
 * page, and a search in every place that is still free. The address holds the
 * choice, so the server sends the comparison itself.
 */
export function CompareCountrySelector({ selected }: { selected: readonly SelectedCountryCard[] }) {
  const router = useRouter();
  const [loading, startTransition] = useTransition();
  const slugs = selected.map(({ slug }) => slug);
  const chosen = slugs.join(" ");
  const root = useRef<HTMLDivElement>(null);
  /** The country just added, or "" after one was removed: the control that had the focus goes away with the change. */
  const moved = useRef<string | null>(null);
  const open = (next: readonly string[], to: string) => {
    moved.current = to;
    startTransition(() => router.replace(comparePath(next), { scroll: false }));
  };

  useEffect(() => {
    if (moved.current === null) return;
    const to = moved.current;
    moved.current = null;
    const added = to ? root.current?.querySelector<HTMLElement>(`[data-country="${CSS.escape(to)}"] a`) : null;
    (added ?? root.current?.querySelector<HTMLElement>("input"))?.focus({ preventScroll: true });
  }, [chosen]);

  return (
    <div className="compare-choice" aria-busy={loading} ref={root}>
      {ASK.map((ask, index) => {
        const country = selected[index];
        const color = COMPARISON_COLORS[index];
        // Only the next free place asks; the one after it would leave a hole.
        if (!country && index > selected.length) return null;
        return (
          <div key={country?.slug ?? ask} className="compare-slot" data-country={country?.slug}>
            <span className="compare-key" data-edge={needsEdge(color) ? "" : undefined} style={{ "--chart-mark": color } as CSSProperties} />
            {country ? (
              <>
                <div className="compare-slot__name">
                  <CountryFlag iso2={country.iso2} size={28} decorative />
                  <IntentLink href={`/country/${country.slug}`}>{country.name}</IntentLink>
                  <Button variant="quiet" size="sm" onClick={() => open(slugs.filter((slug) => slug !== country.slug), "")} aria-label={`Remove ${country.name}`}>
                    <X aria-hidden="true" />
                  </Button>
                </div>
                <JurisdictionStatusDisclosure status={country.status} />
              </>
            ) : (
              <CountrySearchCombobox excludeSlugs={slugs} placeholder={ask} ariaLabel={ask} onSelect={({ slug }) => open([...slugs, slug], slug)} />
            )}
          </div>
        );
      })}
      <p className="compare-choice__status" role="status">
        {loading ? "Loading the comparison" : ""}
      </p>
    </div>
  );
}
