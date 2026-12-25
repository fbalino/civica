import { ExternalLink } from "lucide-react";

import { Popover } from "@/components/editorial/Popover";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import "./jurisdiction-status.css";

/** What kind of place this is, and the sources and scope behind that word. */
export function JurisdictionStatusDisclosure({
  status,
  placement = "surface",
}: {
  status: JurisdictionStatusPresentation;
  placement?: "surface" | "hero";
}) {
  return (
    <span className={`jurisdiction-status-disclosure jurisdiction-status-disclosure--${placement}`}>
      <Popover
        label={`${status.label} scope and sources`}
        triggerClassName="jurisdiction-status-disclosure__trigger"
        trigger={
          <>
            {status.label}
            <span className="jurisdiction-status-disclosure__hint">Scope &amp; sources</span>
          </>
        }
      >
        <p>{status.note}</p>
        {status.administeringJurisdictionIso3 ? (
          <p>
            Administering relationship:{" "}
            <strong>{status.administeringJurisdictionIso3}</strong>
          </p>
        ) : null}
        <p className="jurisdiction-status-disclosure__meta">
          Reviewed {status.reviewedAt} under {status.version}.{" "}
          {status.includeInSovereignStateCounts
            ? "Included in Civica sovereign-state totals."
            : "Excluded from Civica sovereign-state totals."}
        </p>
        <ul className="jurisdiction-status-disclosure__sources">
          {status.sources.map((source) => (
            <li key={source.id}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.label}
                <ExternalLink aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </Popover>
    </span>
  );
}
