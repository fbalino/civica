"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { CountryFlag } from "@/components/CountryFlag";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";

export interface SelectedCountryCard {
  slug: string;
  name: string;
  iso2: string | null;
  status: JurisdictionStatusPresentation;
  governmentType: string | null;
  continent: string | null;
  populationLabel: string | null;
}

function CountryPicker({
  excludeSlugs,
  selectedCard,
  onSelect,
  onRemove,
  placeholder,
  slotLabel,
  seriesColor,
  loading,
}: {
  /** Countries already chosen in another slot. */
  excludeSlugs: readonly string[];
  selectedCard: SelectedCountryCard | null;
  onSelect: (slug: string) => void;
  onRemove: () => void;
  placeholder: string;
  slotLabel: string;
  seriesColor: string;
  /** The page for the last choice is on its way. */
  loading: boolean;
}) {
  if (selectedCard) {
    const meta = [
      selectedCard.status.label,
      selectedCard.governmentType,
      selectedCard.continent,
      selectedCard.populationLabel,
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <div
        className="ci-compare-picker-card"
        style={{ borderTopColor: seriesColor }}
      >
        <div className="ci-compare-picker-slot">{slotLabel}</div>
        <div className="ci-compare-picker-name">
          <CountryFlag iso2={selectedCard.iso2} size={20} decorative />
          <span>{selectedCard.name}</span>
        </div>
        <div className="ci-compare-picker-meta">
          {meta || "Profile data pending"}
        </div>
        <JurisdictionStatusDisclosure status={selectedCard.status} />
        <button
          onClick={onRemove}
          className="ci-compare-picker-remove"
          aria-label={`Remove ${selectedCard.name}`}
        >
          Remove
        </button>
      </div>
    );
  }

  return (
    <div
      className="ci-compare-picker-card"
      style={{ borderTopColor: seriesColor }}
    >
      <div className="ci-compare-picker-slot">{slotLabel}</div>
      <CountrySearchCombobox
        excludeSlugs={excludeSlugs}
        placeholder={placeholder}
        ariaLabel={placeholder}
        compact
        onSelect={(country) => onSelect(country.slug)}
      />
      <div className="ci-compare-picker-empty" role="status">
        {loading ? "Loading comparison…" : "Select a country to compare"}
      </div>
    </div>
  );
}

export function CompareCountrySelector({
  selectedCards,
}: {
  selectedCards: readonly SelectedCountryCard[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, startTransition] = useTransition();
  const current = searchParams.getAll("c");

  const updateUrl = useCallback(
    (slugs: string[]) => {
      const params = new URLSearchParams();
      slugs.forEach((s) => params.append("c", s));
      const nextUrl = params.toString()
        ? `/compare?${params.toString()}`
        : "/compare";
      startTransition(() => router.replace(nextUrl, { scroll: false }));
    },
    [router],
  );

  const slots: Array<string | null> = [
    current[0] ?? null,
    current[1] ?? null,
    current[2] ?? null,
  ];
  const slotLabels = ["Country A", "Country B", "Country C"];
  const seriesColors = [
    "var(--series-a)",
    "var(--series-b)",
    "var(--series-c)",
  ];

  return (
    <div className="compare-selector-grid" aria-busy={loading}>
      {slots.map((slug, i) => (
        <CountryPicker
          key={i}
          excludeSlugs={current}
          selectedCard={selectedCards.find((card) => card.slug === slug) ?? null}
          placeholder={
            i === 0
              ? "Select first country..."
              : i === 1
                ? "Select second country..."
                : "Add third (optional)..."
          }
          slotLabel={slotLabels[i]}
          seriesColor={seriesColors[i]}
          loading={loading}
          onSelect={(s) => {
            const next = [...slots];
            next[i] = s;
            updateUrl(next.filter((value): value is string => Boolean(value)));
          }}
          onRemove={() => {
            const next = [...slots];
            next[i] = null;
            updateUrl(next.filter((value): value is string => Boolean(value)));
          }}
        />
      ))}
    </div>
  );
}
