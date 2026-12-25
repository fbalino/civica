"use client";

import { useLandedSection } from "@/hooks/useLandedSection";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "governance-evidence", label: "Evidence" },
  { id: "longitudinal", label: "History" },
  { id: "conditions", label: "Conditions" },
  { id: "chambers", label: "Chambers" },
  { id: "elections", label: "Elections" },
  { id: "international", label: "International" },
];
const SECTION_IDS = SECTIONS.map((section) => section.id);

interface CompareSectionNavProps {
  countryLabels: string[];
}

export function CompareSectionNav({ countryLabels }: CompareSectionNavProps) {
  const active = useLandedSection(SECTION_IDS);

  return (
    <nav className="compare-section-nav" aria-label="Compare sections">
      <div className="compare-section-nav-inner">
        <div className="compare-section-nav-countries" aria-hidden="true">
          {countryLabels.length === 0 ? (
            <span style={{ color: "var(--color-text-tertiary)" }}>
              Select countries
            </span>
          ) : (
            countryLabels.join(" · ")
          )}
        </div>
        <div className="compare-section-nav-links">
          {SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className={`compare-section-nav-link${active === section.id ? " is-active" : ""}`}
            >
              {section.label}
            </a>
          ))}
        </div>
      </div>
    </nav>
  );
}
