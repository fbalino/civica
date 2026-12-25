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

import { useMemo, useState } from "react";
import { IdeologyCompass, type CompassParty } from "./IdeologyCompass";
import { DataValueState } from "@/components/DataValueState";
import { DataTable, type Column } from "@/components/editorial/DataTable";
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
import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import { EmptyState, Note } from "@/components/editorial/Notice";
import { Select, Filters, Checkbox, type SelectOption } from "@/components/editorial/Field";
import { Disclosure } from "@/components/editorial/Disclosure";

/** Every dot references one shared legend of the page's few sources. */
const SOURCE_SCOPE = "parties";

const ALL = "__all__";

/** Rows drawn at first: the full list is over a thousand. The compass takes them all. */
const PAGE_SIZE = 100;

/** A gap in the record, never a made-up answer. */
const NOT_RECORDED = <DataValueState status="not_observed" label="Not recorded" />;

/** Chambers left out of every count, dot, and share above, with the reason. */
function WithheldChambers({ chambers }: { chambers: PartyBrowserModel["withheldChambers"] }) {
  if (chambers.length === 0) return null;
  return (
    <Disclosure
      look="line"
      summary={
        <>
        {formatPublicNumber(chambers.length)}{" "}
        {chambers.length === 1 ? "chamber is" : "chambers are"} left out because
        the source&rsquo;s party counts cannot be its current membership
      </>
      }
    >
      <ul className="parties-withheld">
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
    </Disclosure>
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
        <DataValueState status="missing" label="Composition source not recorded" />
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
  // Countries available under the region filter (so the country picker only
  // offers countries in the chosen region).
  const countryItems = useMemo<SelectOption[]>(() => {
    const list = countries
      .filter((c) => region === ALL || c.region === region)
      .map((c) => ({ value: c.slug, label: c.name }));
    return [{ value: ALL, label: "All countries" }, ...list];
  }, [countries, region]);

  const regionItems = useMemo<SelectOption[]>(
    () => [
      { value: ALL, label: "All regions" },
      ...regions.map((r) => ({ value: r, label: r })),
    ],
    [regions],
  );

  const coalitionItems: SelectOption[] = useMemo(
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

  /** A new set of filters starts the table again from its first rows. */
  const filterKey = `${region}|${countrySlug}|${coalition}|${onlyWithIdeology}`;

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
  const columns: Column<BrowserPartyRow>[] = useMemo(
    () => [
      {
        id: "party",
        label: "Party",
        sortValue: (p) => p.partyName.toLowerCase(),
        cell: (p) => (
          <span className="parties-cell-party">
            <span
              className="parties-cell-swatch"
              aria-hidden
              style={{ background: p.color ?? "var(--ink-3)" }}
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
        cell: (p) => (
          <span className="parties-cell-country">
            <CountryFlag iso2={p.country.iso2} size={20} decorative />
            <span className="parties-cell-country-name">{p.country.name}</span>
          </span>
        ),
      },
      {
        id: "chamber",
        priority: 2,
        label: "Chamber",
        sortValue: (p) => p.chamber.toLowerCase(),
        cell: (p) => p.chamber,
      },
      {
        id: "seats",
        label: "Seats",
        numeric: true,
        sortValue: (p) => p.seatCount,
        cell: (p) => formatPublicNumber(p.seatCount),
      },
      {
        id: "share",
        priority: 2,
        label: "Seat share",
        numeric: true,
        sortValue: (p) => p.seatShare,
        cell: (p) =>
          p.seatShare != null ? `${(p.seatShare * 100).toFixed(1)}%` : null,
      },
      {
        id: "coalition",
        priority: 2,
        label: "Government role",
        sortValue: (p) => (p.coalitionStatus === "in_government" ? 1 : 0),
        cell: (p) => (p.coalitionStatus === "in_government" ? "In government" : NOT_RECORDED),
      },
      {
        id: "ideology",
        label: "Ideology",
        // Sort by economic L–R; unrecorded sort to the bottom via null.
        sortValue: (p) => p.position?.economicLR ?? null,
        cell: (p) => (p.position ? ideologyLabelForEconLR(p.position.economicLR) : NOT_RECORDED),
      },
      {
        id: "economic_lr",
        priority: 3,
        label: "Economic L–R",
        numeric: true,
        sortValue: (p) => p.position?.economicLR ?? null,
        cell: (p) =>
          p.position ? p.position.economicLR.toFixed(2) : NOT_RECORDED,
      },
      {
        id: "anti_pluralism",
        priority: 3,
        label: "Anti-pluralism",
        numeric: true,
        sortValue: (p) => p.position?.antiPlural ?? null,
        cell: (p) =>
          p.position ? p.position.antiPlural.toFixed(2) : NOT_RECORDED,
      },
      {
        id: "provenance",
        priority: 3,
        label: "Source",
        cell: (p) => (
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
      <Filters label="Filter parties">
        <Select label="Region" value={region} options={regionItems} onValueChange={(v) => {
            setRegion(v);
            // Reset country if it no longer belongs to the chosen region.
            if (v !== ALL) {
              const stillValid =
                countrySlug === ALL ||
                countries.some((c) => c.slug === countrySlug && c.region === v);
              if (!stillValid) setCountrySlug(ALL);
            }
          }} />
        <Select label="Country" value={countrySlug} options={countryItems} onValueChange={setCountrySlug} />
        <Select label="Government role" value={coalition} options={coalitionItems} onValueChange={setCoalition} />
        <Checkbox label="Has ideology" checked={onlyWithIdeology} onChange={(event) => setOnlyWithIdeology(event.target.checked)} />
      </Filters>

      {/* Result count */}
      <div className="parties-result-row">
        <span className="parties-result-count">
          Showing {formatPublicNumber(filtered.length)} of{" "}
              {formatPublicNumber(parties.length)} parties
        </span>
      </div>

      <Note>
        <p>
          A governing party is recorded in{" "}
          {formatPublicNumber(facets.chambersWithGovernment)} of{" "}
          {formatPublicNumber(facets.chambers)} chambers. Everywhere else the
          government role reads &ldquo;Not recorded&rdquo;, which does not mean
          opposition.
        </p>
      </Note>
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
          <DataTable
            key={filterKey}
            caption="Parties holding seats in a national chamber"
            captionHidden
            columns={columns}
            rows={filtered}
            rowKey={(p) => p.id}
            sort={{ by: "seats", direction: "descending" }}
            limit={{ rows: PAGE_SIZE, noun: "parties" }}
          />
        </>
      ) : (
        <EmptyState title="No parties match these filters.">
          <p>Try widening the region or clearing the “Has ideology” toggle.</p>
        </EmptyState>
      )}
    </>
  );
}
