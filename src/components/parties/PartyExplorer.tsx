"use client";

/**
 * PartyExplorer — the interactive client for /parties. It owns the filter state
 * and drives BOTH the ideology compass and the sortable party table from one
 * server-fetched list (no client fetching): filtering narrows the compass and
 * the table together.
 *
 * (Named PartyExplorer, not PartyBrowser, to stay distinct from the per-country
 * hemicycle `src/components/factbook/PartyBrowser.tsx`.)
 *
 * PROVENANCE IS LOAD-BEARING (resolution §5): a party with no DISPLAYABLE
 * V-Party position — none recorded, a fuzzy 'review' match, or a party in a
 * one-party / non-competitive legislature — is shown in the table with an honest
 * "Ideology not recorded" chip and is never plotted on the compass. Nothing is
 * fabricated. Per-metric SourceDots mark seats and positions (V-Party)
 * distinctly. The seats SourceDot reads each party's REAL recorded source
 * (`party.seatsSource`, resolved server-side from the immutable composition
 * run linked to each row) — IPU Parline and the
 * Wikidata fallback sync populate different, non-overlapping chambers, so the
 * source is never assumed to be a single fixed id. A chamber with no recorded
 * complete source tuple (legacy pre-provenance seed data) renders an honest
 * "Source not recorded" chip instead of a SourceDot — never a fabricated one.
 *
 * Controls reuse the SAME primitives as the conditions / government-type pages:
 * the shared canonical `SingleSelectMenu`, the canonical SortableDataTable,
 * Chip, CountryFlag, and SourceDot. No new control styling is invented here.
 *
 * The full list is paginated (PAGE_SIZE below) so the initial DOM
 * stays small; the compass always reflects the ENTIRE filtered set, not just the
 * current page, and every row stays reachable via the pager.
 */

import { useMemo, useRef, useState, useEffect } from "react";
import { IdeologyCompass, type CompassParty } from "./IdeologyCompass";
import { SortableDataTable, type SortableColumn } from "@/components/editorial/SortableDataTable";
import {
  SingleSelectMenu,
  type SingleSelectItem,
} from "@/components/editorial/SingleSelectMenu";
import { Chip } from "@/components/editorial/Pill";
import { Button } from "@/components/editorial/Button";
import { CountryFlag } from "@/components/CountryFlag";
import { ResearchVisualizationDisclosure } from "@/components/research/ResearchVisualizationDisclosure";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { sourceLabel } from "@/lib/data/sources";
import { ideologyLabelForEconLR } from "@/lib/parties/ideology-labels";
import {
  browserPartyRows,
  type BrowserPartyRow,
  type PartyBrowserModel,
} from "@/lib/parties/browser-model";
import type { RecordedCoalitionStatus } from "@/lib/legislatures/composition";
import { TableScroll } from "@/components/editorial/TableScroll";
import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";

/** Every dot references one shared legend of the page's few sources. */
const SOURCE_SCOPE = "parties";

const ALL = "__all__";

// Default rows rendered before "Show all" — bounds the initial DOM (the full
// list is over a thousand rows). The compass always uses
// the FULL filtered set; only the table body is capped.
const PAGE_SIZE = 100;

// ─── Coalition + ideology cell renderers ─────────────────────────────────────

function CoalitionChip({ status }: { status: RecordedCoalitionStatus }) {
  return status === "in_government" ? (
    <Chip variant="sage" size="sm">
      In government
    </Chip>
  ) : (
    <Chip variant="neutral" size="sm">
      Not recorded
    </Chip>
  );
}

/** Chambers left out of every count, dot, and share above, with the reason. */
function WithheldChambers({ chambers }: { chambers: PartyBrowserModel["withheldChambers"] }) {
  if (chambers.length === 0) return null;
  return (
    <details className="parties-withheld">
      <summary>
        {formatPublicNumber(chambers.length)}{" "}
        {chambers.length === 1 ? "chamber is" : "chambers are"} left out because
        the source&rsquo;s party counts cannot be its current membership
      </summary>
      <ul>
        {chambers.map((entry) => (
          <li key={entry.id}>
            <strong>
              {entry.country}, {entry.chamber}.
            </strong>{" "}
            {entry.reason} Source:{" "}
            {entry.sourceId ? sourceLabel(entry.sourceId) : "not recorded"}.
          </li>
        ))}
      </ul>
    </details>
  );
}

function IdeologyCell({ party }: { party: BrowserPartyRow }) {
  if (!party.position) {
    // Honest gap treatment — never a fabricated position.
    return (
      <span className="parties-cell-ideology">
        <Chip variant="neutral" size="sm">
          Ideology not recorded
        </Chip>
      </span>
    );
  }
  const { tone, label } = ideologyLabelForEconLR(party.position.economicLR);
  return (
    <span className="parties-cell-ideology">
      <Chip variant={tone} size="sm">
        {label}
      </Chip>
    </span>
  );
}

/**
 * Seats/coalition provenance for one party row. Reads the REAL per-chamber
 * source recorded in `party_composition_runs` (`party.seatsSource`, resolved by
 * `getPartiesForBrowser`), never a hardcoded sync id: IPU Parline and the
 * Wikidata fallback sync populate different chambers, so assuming one source
 * for every row would misattribute roughly half of them. A chamber with no
 * complete source tuple (legacy pre-provenance seed data) renders an
 * honest "Source not recorded" chip — never a fabricated SourceDot.
 */
function AttributeSource({
  label,
  source,
  detail,
}: {
  label: string;
  source: { id: string; retrievedAt: string; license: string; url: string };
  detail?: string;
}) {
  const retrieved = formatPublicDate(source.retrievedAt, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <span className="parties-source-entry">
      <span>{label}:</span>
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {sourceLabel(source.id)}
      </a>
      {detail ? <span>· {detail}</span> : null}
      <time dateTime={source.retrievedAt}>· retrieved {retrieved}</time>
      <span>· {source.license}</span>
      <SourceDot
        source={source.id}
        retrievedAt={source.retrievedAt}
        legendScope={SOURCE_SCOPE}
      />
    </span>
  );
}

function PartySourcesCell({ party }: { party: BrowserPartyRow }) {
  if (!party.seatsSource) {
    return (
      <span className="parties-source-stack">
        <Chip variant="neutral" size="sm">
          Composition source not recorded
        </Chip>
        {party.position ? (
          <AttributeSource
            label="Ideology"
            source={party.position.source}
            detail={`coded ${party.position.codedYear}`}
          />
        ) : null}
      </span>
    );
  }
  return (
    <span className="parties-source-stack">
      <AttributeSource label="Composition" source={party.seatsSource} />
      {party.position ? (
        <AttributeSource
          label="Ideology"
          source={party.position.source}
          detail={`coded ${party.position.codedYear}`}
        />
      ) : null}
    </span>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

export function PartyExplorer({ model }: { model: PartyBrowserModel }) {
  const { countries, facets, withheldChambers } = model;
  const parties = useMemo(() => browserPartyRows(model), [model]);
  const regions = useMemo(
    () =>
      [...new Set(countries.flatMap((c) => (c.region ? [c.region] : [])))].sort(),
    [countries],
  );
  const [region, setRegion] = useState<string>(ALL);
  const [countrySlug, setCountrySlug] = useState<string>(ALL);
  const [coalition, setCoalition] = useState<string>(ALL);
  const [onlyWithIdeology, setOnlyWithIdeology] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<
    null | "region" | "country" | "coalition"
  >(null);
  // Table pagination — keeps the initial DOM small (default page below).
  const [showAllFilterKey, setShowAllFilterKey] = useState<string | null>(null);

  const menusRef = useRef<HTMLDivElement>(null);

  // Close open menu on outside click / Escape.
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menusRef.current?.contains(e.target as Node)) return;
      setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  // Countries available under the region filter (so the country picker only
  // offers countries in the chosen region).
  const countryItems = useMemo<SingleSelectItem[]>(() => {
    const list = countries
      .filter((c) => region === ALL || c.region === region)
      .map((c) => ({ value: c.slug, label: c.name }));
    return [{ value: ALL, label: "All countries" }, ...list];
  }, [countries, region]);

  const regionItems = useMemo<SingleSelectItem[]>(
    () => [
      { value: ALL, label: "All regions" },
      ...regions.map((r) => ({ value: r, label: r })),
    ],
    [regions],
  );

  const coalitionItems: SingleSelectItem[] = useMemo(
    () => [
      { value: ALL, label: "All parties" },
      { value: "in_government", label: "In government" },
      { value: "not_recorded", label: "Not recorded" },
    ],
    [],
  );

  // Apply the filters over the single server-fetched list — drives BOTH views.
  const filtered = useMemo(() => {
    return parties.filter((p) => {
      if (region !== ALL && p.country.region !== region) return false;
      if (countrySlug !== ALL && p.country.slug !== countrySlug) return false;
      if (coalition !== ALL && p.coalitionStatus !== coalition) return false;
      if (onlyWithIdeology && !p.position) return false;
      return true;
    });
  }, [parties, region, countrySlug, coalition, onlyWithIdeology]);

  // An expanded table applies only to the exact filter set that requested it,
  // so narrowing results never opens already-expanded to thousands of rows.
  const filterKey = `${region}|${countrySlug}|${coalition}|${onlyWithIdeology}`;
  const showAll = showAllFilterKey === filterKey;

  // Rows fed to the table. The compass always uses the FULL `filtered` set; the
  // table body is capped to PAGE_SIZE (seat-ranked, matching the default sort)
  // until "Show all" is pressed. Every row stays reachable via the pager.
  const isPaged = !showAll && filtered.length > PAGE_SIZE;
  const tableRows = useMemo(() => {
    if (!isPaged) return filtered;
    return [...filtered]
      .sort((a, b) => b.seatCount - a.seatCount)
      .slice(0, PAGE_SIZE);
  }, [filtered, isPaged]);

  // Compass gets only the matched (positioned) subset of the filtered list.
  const compassParties: CompassParty[] = useMemo(
    () =>
      filtered
        .filter((p) => p.position != null)
        .map((p) => ({
          id: p.id,
          partyName: p.partyName,
          countryName: p.country.name,
          seatCount: p.seatCount,
          seatShare: p.seatShare,
          color: p.color,
          economicLR: p.position!.economicLR,
          antiPlural: p.position!.antiPlural,
          codedYear: p.position!.codedYear,
        })),
    [filtered],
  );

  const plottedCount = compassParties.length;
  const ideologySource = filtered.find((party) => party.position)?.position
    ?.source;
  const seatCoveragePct =
    facets.totalSeats > 0
      ? Math.round((facets.seatsWithPosition / facets.totalSeats) * 100)
      : 0;

  // ── Table columns ──
  const columns: SortableColumn<BrowserPartyRow>[] = useMemo(
    () => [
      {
        id: "party",
        label: "Party",
        sortValue: (p) => p.partyName.toLowerCase(),
        render: (p) => (
          <span className="parties-cell-party">
            <span
              className="parties-cell-swatch"
              aria-hidden
              style={{ background: p.color ?? "var(--color-text-muted)" }}
            />
            <span className="parties-cell-name" title={p.partyName}>
              {p.partyName}
            </span>
          </span>
        ),
      },
      {
        id: "country",
        label: "Country",
        sortValue: (p) => p.country.name.toLowerCase(),
        render: (p) => (
          <span className="parties-cell-country">
            <CountryFlag iso2={p.country.iso2} size={20} decorative />
            <span className="parties-cell-country-name">{p.country.name}</span>
          </span>
        ),
      },
      {
        id: "chamber",
        label: "Chamber",
        sortValue: (p) => p.chamber.toLowerCase(),
        render: (p) => p.chamber,
      },
      {
        id: "seats",
        label: "Seats",
        numeric: true,
        sortValue: (p) => p.seatCount,
        render: (p) => formatPublicNumber(p.seatCount),
      },
      {
        id: "share",
        label: "Seat share",
        numeric: true,
        sortValue: (p) => p.seatShare ?? -1,
        render: (p) =>
          p.seatShare != null ? `${(p.seatShare * 100).toFixed(1)}%` : null,
      },
      {
        id: "coalition",
        label: "Government role",
        sortValue: (p) => (p.coalitionStatus === "in_government" ? 1 : 0),
        render: (p) => <CoalitionChip status={p.coalitionStatus} />,
      },
      {
        id: "ideology",
        label: "Ideology",
        // Sort by economic L–R; unrecorded sort to the bottom via null.
        sortValue: (p) => p.position?.economicLR ?? null,
        render: (p) => <IdeologyCell party={p} />,
      },
      {
        id: "economic_lr",
        label: "Economic L–R",
        numeric: true,
        sortValue: (p) => p.position?.economicLR ?? null,
        render: (p) =>
          p.position ? p.position.economicLR.toFixed(2) : "Not recorded",
      },
      {
        id: "anti_pluralism",
        label: "Anti-pluralism",
        numeric: true,
        sortValue: (p) => p.position?.antiPlural ?? null,
        render: (p) =>
          p.position ? p.position.antiPlural.toFixed(2) : "Not recorded",
      },
      {
        id: "provenance",
        label: "Source",
        render: (p) => (
          <span className="parties-cell-provenance">
            <PartySourcesCell party={p} />
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <>
      {/* Compass panel */}
      <div className="parties-compass-panel">
        <IdeologyCompass parties={compassParties} scaleBySeatShare />
        <p className="ideology-compass-caption">
          Plotting {formatPublicNumber(plottedCount)} of{" "}
          {formatPublicNumber(filtered.length)} parties in view with a V-Party
          position ({formatPublicNumber(facets.partiesWithPosition)} of{" "}
          {formatPublicNumber(facets.totalParties)} overall, ≈{seatCoveragePct}%
          of listed seats). A party seated in two chambers is listed once for
          each. V-Party&rsquo;s last coded year is 2019, and many positions are
          older; each party&rsquo;s year is in its tooltip and in the table.
          Parties formed or renamed later, and parties in single-party
          legislatures, are listed but not plotted. Dot size reflects each
          party&rsquo;s share of its chamber.
        </p>
        <ResearchVisualizationDisclosure
          title="Party ideology compass"
          description="The sortable Party table below is the full nonvisual equivalent: it carries every party's recorded economic left-right and anti-pluralism values alongside chamber-seat context."
          sources={[
            {
              id: ideologySource?.id ?? "vparty",
              label: ideologySource ? sourceLabel(ideologySource.id) : "V-Party",
              retrievedAt: ideologySource?.retrievedAt ?? null,
            },
          ]}
          missingData="Parties without a displayable V-Party position remain in the table as not recorded and are not assigned a placeholder point."
          dataAccess={{
            kind: "withheld",
            reason:
              "Party-position observation downloads are unavailable until the source-specific redistribution terms are verified.",
          }}
        />
      </div>

      {/* Filters */}
      <div className="parties-filters" ref={menusRef}>
        <SingleSelectMenu
          label="Region"
          ariaLabel="Filter by region"
          value={region}
          items={regionItems}
          open={openMenu === "region"}
          onOpenChange={(o) => setOpenMenu(o ? "region" : null)}
          onSelect={(v) => {
            setRegion(v);
            // Reset country if it no longer belongs to the chosen region.
            if (v !== ALL) {
              const stillValid =
                countrySlug === ALL ||
                countries.some((c) => c.slug === countrySlug && c.region === v);
              if (!stillValid) setCountrySlug(ALL);
            }
          }}
          minWidth={170}
        />
        <SingleSelectMenu
          label="Country"
          ariaLabel="Filter by country"
          value={countrySlug}
          items={countryItems}
          open={openMenu === "country"}
          onOpenChange={(o) => setOpenMenu(o ? "country" : null)}
          onSelect={setCountrySlug}
          minWidth={210}
        />
        <SingleSelectMenu
          label="Government role"
          ariaLabel="Filter by recorded government role"
          value={coalition}
          items={coalitionItems}
          open={openMenu === "coalition"}
          onOpenChange={(o) => setOpenMenu(o ? "coalition" : null)}
          onSelect={setCoalition}
          minWidth={180}
        />
        <label className="parties-filter-toggle">
          <input
            type="checkbox"
            checked={onlyWithIdeology}
            onChange={(e) => setOnlyWithIdeology(e.target.checked)}
          />
          Has ideology
        </label>
      </div>

      {/* Result count */}
      <div className="parties-result-row">
        <span className="parties-result-count">
          {isPaged ? (
            <>
              Showing the top {formatPublicNumber(PAGE_SIZE)} by seats of{" "}
              {formatPublicNumber(filtered.length)} matching parties
            </>
          ) : (
            <>
              Showing {formatPublicNumber(filtered.length)} of{" "}
              {formatPublicNumber(parties.length)} parties
            </>
          )}
        </span>
      </div>

      <p className="parties-coverage-note">
        A governing party is recorded in{" "}
        {formatPublicNumber(facets.chambersWithGovernment)} of{" "}
        {formatPublicNumber(facets.chambers)} chambers. Everywhere else the
        government role reads &ldquo;Not recorded&rdquo;, which does not mean
        opposition.
      </p>
      <WithheldChambers chambers={withheldChambers} />

      {/* Sortable table */}
      {filtered.length > 0 ? (
        <>
          <SourceDotLegend
            scope={SOURCE_SCOPE}
            dots={model.sources.map(({ id, retrievedAt }) => ({
              source: id,
              retrievedAt,
            }))}
          />
          <TableScroll>
            <SortableDataTable
              columns={columns}
              rows={tableRows}
              getRowKey={(p) => p.id}
              initialSort={{ columnId: "seats", direction: "desc" }}
            />
          </TableScroll>
          {isPaged ? (
            <div className="parties-pager">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowAllFilterKey(filterKey)}
              >
                Show all {formatPublicNumber(filtered.length)} parties
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="editorial-empty">
          No parties match these filters. Try widening the region or clearing
          the &ldquo;Has ideology&rdquo; toggle.
        </p>
      )}
    </>
  );
}
