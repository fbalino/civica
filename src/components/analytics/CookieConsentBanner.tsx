"use client";

import { useAnalyticsConsent } from "@/components/analytics/AnalyticsConsent";
import { CookieConsentPanel } from "@/components/analytics/CookieConsentPanel";

/**
 * Consent banner for optional product analytics.
 *
 * Shown only when analytics is configured for the deployment AND the reader
 * has not yet decided. Nothing is loaded while the banner is open: declining
 * is not a "reject after the fact" but a state the reader was already in.
 */
export function CookieConsentBanner() {
  const { state, configured, internal, decide } = useAnalyticsConsent();

  // Internal traffic is never asked: there is nothing to consent to,
  // because analytics cannot load on this browser at all.
  if (!configured || internal || state !== "pending") return null;

  return (
    <div
      className="cookie-consent"
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-body"
    >
      <CookieConsentPanel id="cookie-consent" onDecide={decide} />
    </div>
  );
}
