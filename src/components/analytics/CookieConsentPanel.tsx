"use client";

import Link from "next/link";

import { Button } from "@/components/editorial/Button";
import type { AnalyticsConsentDecision } from "@/lib/analytics/consent";

/**
 * The question itself. Accept and decline carry equal visual weight. The
 * banner names itself with the two ids this gives the title and the words.
 */
export function CookieConsentPanel({ id, onDecide }: { id: string; onDecide?: (decision: AnalyticsConsentDecision) => void }) {
  return (
    <div className="cookie-consent__panel">
      <div className="cookie-consent__copy">
        <p id={`${id}-title`} className="cookie-consent__title">
          Can Civica count page visits?
        </p>
        <p id={`${id}-body`} className="cookie-consent__body">
          If you allow it, Civica records which page addresses are opened, to
          decide what to work on next. There is no session recording, no
          advertising and no profile of you. If you decline, no analytics code
          loads. Details are on the{" "}
          <Link href="/privacy#analytics">privacy page</Link>.
        </p>
      </div>
      <div className="cookie-consent__actions">
        <Button size="sm" onClick={() => onDecide?.("granted")}>
          Allow
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onDecide?.("denied")}>
          Decline
        </Button>
      </div>
    </div>
  );
}
