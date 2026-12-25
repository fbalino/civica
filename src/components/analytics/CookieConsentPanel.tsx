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
          Help us see which parts of the atlas get used
        </p>
        <p id={`${id}-body`} className="cookie-consent__body">
          With your permission, Civica counts which pages get opened, so we
          know where to put the next round of work. It records page
          addresses, not you: no session recording, no advertising, no
          profile. Decline and no analytics code loads at all. Details on
          the <Link href="/privacy#analytics">privacy page</Link>.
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
