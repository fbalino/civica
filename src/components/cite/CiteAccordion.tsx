"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Check, Download } from "lucide-react";
import {
  formatAPA,
  formatBibTeX,
  formatChicago,
  formatJSON,
  type CiteInput,
} from "@/lib/cite/format";
import { RIGHTS_REGISTRY_PATH } from "@/lib/claims/reuse-rights";
import "./cite-accordion.css";
import { Button } from "@/components/editorial/Button";
import { Disclosure } from "@/components/editorial/Disclosure";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";

export interface CiteAccordionProps {
  /** Country / subject of the page being cited. */
  subject: string;
  /** Friendly tab/page title — "Structure", "Scores & Rankings", etc. */
  pageTitle: string;
  /** Canonical URL (origin + path). Defaults to current page. */
  url?: string;
  /**
   * The data's real vintage / `last_sync_at` for this page — drives the
   * citation's publication date (the year in APA/BibTeX/Chicago).
   * Accepts a `Date` or an ISO-ish string ("2026-05-05", "2024-12-31",
   * or any value `new Date()` parses). When omitted/null/unparseable
   * the citation shows "n.d." rather than fabricating today's date as
   * the data's vintage. The access date (today) is shown separately.
   * Pass the real handle wherever one exists (e.g. a quarterly cut date
   * or `composite.calculatedAt`); leave unset only when the page truly
   * has no dated data yet.
   */
  dataVintage?: Date | string | null;
  /** Slug used by the data download endpoint (`/api/v1/countries/<slug>`). */
  downloadSlug?: string;
  /** Optional dataset list for the BibTeX note + footer. */
  sourceNames?: string[];
  /** The last section of a document: the row is that section's heading. */
  heading?: boolean;
}

type Format = "apa" | "bibtex" | "chicago" | "json";

const FORMAT_LABEL: Record<Format, string> = {
  apa: "APA",
  bibtex: "BibTeX",
  chicago: "Chicago",
  json: "JSON",
};

/**
 * Phase E — Cite & Embed accordion.
 *
 * Sits at the bottom of every country tab. Closed: a single "Cite this
 * page" affordance. Open: tabbed citation strings (APA / BibTeX /
 * Chicago / JSON) with a copy button per format. The JSON tab emits a
 * structured, CSL-flavoured citation record the reader can paste into a
 * reference manager — it is always available. Separately, a "Download as
 * JSON" link to the v1 API (the page's full underlying dataset, not the
 * citation) is shown only when a `downloadSlug` is supplied (i.e. on
 * per-country pages where `/api/v1/countries/<slug>` actually serves that
 * page's data). That endpoint requires an explicit temporal selection
 * (DAT-031), so the link always carries `as_of` — dropping it makes the
 * download return 400.
 *
 * Two dates, kept distinct: the citation's publication date is the
 * data's real `dataVintage` (or "n.d." when unknown — never today),
 * while `accessedAt` is the reader's access date. The canonical URL +
 * the data vintage are the snapshot markers, so a citation copied today
 * still resolves and still names the data's actual version in 2030.
 */
export function CiteAccordion({
  subject,
  pageTitle,
  url,
  dataVintage,
  downloadSlug,
  sourceNames,
  heading = false,
}: CiteAccordionProps) {
  const [active, setActive] = useState<Format>("apa");
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  // Pages are served from a cache that can be days old, so the date in the
  // HTML is only a stand-in. Opening the accordion sets the real access date,
  // and the text below is keyed by it so the browser replaces the cached one.
  // It also runs when the element attaches: a reader can open the accordion
  // before the page's JavaScript is there to hear the toggle.
  const [accessedAt, setAccessedAt] = useState(() => new Date());
  const dateWhenOpen = useCallback((details: HTMLDetailsElement | null) => {
    if (details?.open) setAccessedAt(new Date());
  }, []);

  // The DATA's vintage — the publication date of the citation, read as a UTC
  // date. Unparseable/absent → null → formatters emit "n.d.".
  const dataDate = useMemo<Date | null>(() => {
    if (!dataVintage) return null;
    const parsed = new Date(dataVintage);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }, [dataVintage]);
  const resolvedUrl = useMemo(() => {
    if (url) return url;
    if (typeof window === "undefined") return "";
    const u = new URL(window.location.href);
    // Drop ?house= and other transient query params from the citation
    // URL — they're not part of the canonical resource.
    u.search = "";
    u.hash = "";
    return u.toString();
  }, [url]);

  const input: CiteInput = useMemo(
    () => ({
      subject,
      pageTitle,
      url: resolvedUrl,
      accessedAt,
      dataDate,
      sourceNames,
    }),
    [subject, pageTitle, resolvedUrl, accessedAt, dataDate, sourceNames],
  );

  const text = useMemo(() => {
    if (!resolvedUrl) return "";
    if (active === "apa") return formatAPA(input);
    if (active === "bibtex") return formatBibTeX(input);
    if (active === "json") return formatJSON(input);
    return formatChicago(input);
  }, [active, input, resolvedUrl]);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1400);
    } catch {
      /* ignore */
    }
  };

  return (
    <Disclosure
      className="cite-accordion"
      summary={heading ? <h2>Cite this page</h2> : "Cite this page"}
      meta="APA, BibTeX, Chicago, JSON"
      ref={dateWhenOpen}
      // The same early opening leaves an `open` attribute the server never sent.
      suppressHydrationWarning
      onToggle={(event) => dateWhenOpen(event.currentTarget)}
    >
        <SegmentedControl
          ariaLabel="Citation format"
          value={active}
          options={(Object.keys(FORMAT_LABEL) as Format[]).map((value) => ({ value, label: FORMAT_LABEL[value] }))}
          onChange={(format) => {
            setActive(format);
            if (copyTimerRef.current) {
              clearTimeout(copyTimerRef.current);
              copyTimerRef.current = null;
            }
            setCopied(false);
          }}
        />

        <pre key={accessedAt.getTime()} className="cite-text" aria-live="polite" suppressHydrationWarning>
          {text}
        </pre>

        <div className="actions">
          <Button variant="secondary" size="sm" onClick={handleCopy} aria-label={`Copy ${FORMAT_LABEL[active]} citation`}>
            {copied ? (
              <>
                <Check size={13} aria-hidden="true" /> Copied
              </>
            ) : (
              <>
                <Copy size={13} aria-hidden="true" /> Copy
              </>
            )}
          </Button>
          {downloadSlug ? (
            <Button variant="secondary" size="sm" href={`/api/v1/countries/${downloadSlug}?as_of=live`} download={`civica-${downloadSlug}.json`}>
              <Download size={13} aria-hidden="true" /> Download as JSON
            </Button>
          ) : null}
        </div>

        {sourceNames && sourceNames.length > 0 ? (
          <div className="cite-sources">
            <span className="cite-sources-label">Sources:</span>{" "}
            {sourceNames.join(", ")}
          </div>
        ) : null}

        <div className="cite-rights-note">
          Citing is a request for credit, not a reuse license.{" "}
          <a href={RIGHTS_REGISTRY_PATH}>Reuse terms</a>
        </div>
    </Disclosure>
  );
}
