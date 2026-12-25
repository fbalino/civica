"use client";

import { useMemo } from "react";
import type { CSSProperties, ReactElement } from "react";
import Link from "next/link";
import { WORLD_PATHS } from "./world-paths";
import { IntentLink } from "@/components/IntentLink";
import { buildNeIdMap, proj } from "./map-geom";
import { useMapPaths } from "./useMapPaths";
import { Reveal } from "@/components/motion/Reveal";
import {
  type OrgDetail,
  type OrgMember,
  ORG_TYPE_COLOR,
  ORG_TYPE_LABEL,
} from "./organizations";
import { SourceDot } from "@/components/SourceDot";
import { ResearchVisualizationDisclosure } from "@/components/research/ResearchVisualizationDisclosure";

const ORG_MAP_MARKER_COORDS: Record<string, [number, number]> = {
  and: [1.52, 42.51],
  atg: [-61.8, 17.06],
  are: [54.3, 24.4],
  aze: [47.58, 40.14],
  bhr: [50.55, 26.07],
  brb: [-59.54, 13.19],
  caf: [20.94, 6.61],
  cpv: [-23.62, 15.12],
  com: [43.33, -11.65],
  cyp: [33.43, 35.13],
  esh: [-12.89, 24.22],
  grd: [-61.68, 12.12],
  gnb: [-15.18, 11.8],
  lbn: [35.86, 33.85],
  lie: [9.55, 47.16],
  lux: [6.13, 49.82],
  mco: [7.42, 43.74],
  mlt: [14.38, 35.94],
  mus: [57.55, -20.2],
  pse: [35.2, 31.9],
  qat: [51.18, 25.35],
  smr: [12.46, 43.94],
  sgp: [103.82, 1.35],
  stp: [6.61, 0.19],
  syc: [55.45, -4.68],
  swz: [31.47, -26.52],
};

/** A country shape, linked to its page when the Atlas has one. */
function MapCountry({
  member,
  children,
}: {
  member: OrgMember | undefined;
  children: ReactElement;
}) {
  return member?.inAtlas ? (
    <IntentLink href={`/country/${member.slug}`} tabIndex={-1}>
      {children}
    </IntentLink>
  ) : (
    children
  );
}

/**
 * Phase A.5 — Organization detail view, recovered from the deleted
 * AtlasApp.tsx (commit df32da9^). Renders a masthead, member stats,
 * a world map with member countries highlighted in the organization
 * type's color, regional distribution bars, and a sortable member
 * list. Lives at /atlas/organizations/[slug] inside the shell.
 */
export function OrgDetailPanel({
  detail,
  mapCountries,
}: {
  detail: OrgDetail;
  /** Map-eligible countries: the outlines a member can be linked to. */
  mapCountries: ReadonlyArray<{ id: string }>;
}) {
  const neIdMap = useMemo(() => buildNeIdMap(mapCountries), [mapCountries]);
  const { mapPaths, mapLoaded } = useMapPaths(mapCountries, neIdMap);

  const o = detail.organization;
  const typeVar = ORG_TYPE_COLOR[o.type];
  const typeLabel = ORG_TYPE_LABEL[o.type];

  // ATL-012 — dated relationships, not timeless facts: a membership row can
  // be historical (status: "withdrawn"). The stat band, map fill, and
  // regional breakdown all describe the CURRENT footprint; the full roster
  // below (including withdrawn rows) is where the dated history lives.
  const currentMembers = detail.members.filter((m) => m.status !== "withdrawn");
  const formerMembers = detail.members.filter((m) => m.status === "withdrawn");

  // A selected roster names only the members Civica has checked, so nothing
  // may be inferred from who is missing: no shares, no "not a member".
  const isComplete = detail.membershipSource.coverage === "complete";
  const absentLabel = isComplete ? "Not a member" : "Not recorded here";
  const absentFill = isComplete
    ? "var(--color-surface-tertiary)"
    : "url(#organization-not-recorded)";

  const founding = currentMembers.filter(
    (m) => (m.role ?? "").toLowerCase() === "founding",
  ).length;
  const observers = currentMembers.filter(
    (m) => (m.role ?? "").toLowerCase() === "observer",
  ).length;
  // The Francophonie's published total counts observers, so its roster does.
  const membersNoun = observers > 0 ? "members and observers" : "members";
  const { checkedOn } = detail.membershipSource;

  const memberIds = new Set(currentMembers.map((m) => m.id));
  const memberById = new Map(currentMembers.map((m) => [m.id, m]));
  const highlightedCount = currentMembers.length;
  const mappedMemberIds = new Set(
    mapLoaded
      ? mapPaths
          .map((p) => p.id)
          .filter((id): id is string => !!id && memberIds.has(id))
      : Object.keys(WORLD_PATHS).filter((id) => memberIds.has(id)),
  );
  const markerMembers = currentMembers
    .filter((m) => !mappedMemberIds.has(m.id) && ORG_MAP_MARKER_COORDS[m.id])
    .map((m) => {
      const [lon, lat] = ORG_MAP_MARKER_COORDS[m.id];
      const [x, y] = proj(lon, lat);
      return { ...m, x, y };
    });

  const regionCounts = new Map<string, number>();
  for (const m of currentMembers) {
    regionCounts.set(m.region, (regionCounts.get(m.region) ?? 0) + 1);
  }
  const regionOrder = ["Americas", "Europe", "Africa", "Asia", "Oceania"];
  const totalMembers = currentMembers.length || 1;

  const foundedLine = o.foundedYear ? `FOUNDED ${o.foundedYear}` : null;
  const hqLine = o.hqCountry ? `HQ ${o.hqCountry.toUpperCase()}` : null;
  const eyebrowTail = [foundedLine, hqLine].filter(Boolean).join(" · ");
  const membershipMapTitle = `${o.name} current membership map`;
  const membershipMapDescription = isComplete
    ? `All ${highlightedCount} members as of ${checkedOn} are highlighted. The member list below gives each country, its join year and role where recorded, and withdrawn memberships.`
    : `${highlightedCount} of ${o.memberCount} ${membersNoun} are recorded here and highlighted. Hatched countries are not recorded here and may be members. The list below names the recorded ${membersNoun}.`;

  const sortedMembers = [...detail.members].sort(
    (a, b) =>
      (a.joinYear ?? 9999) - (b.joinYear ?? 9999) ||
      a.name.localeCompare(b.name, "en"),
  );

  return (
    <>
      <div
        className="org-masthead"
        style={{ "--org-color": typeVar } as CSSProperties}
      >
        <div className="badge" aria-hidden="true">
          {o.name.slice(0, 3)}
        </div>
        <div>
          <div className="eyebrow">
            {typeLabel.toUpperCase()} &middot; {o.slug.toUpperCase()}
            {eyebrowTail ? <> &middot; {eyebrowTail}</> : null}
          </div>
          <h1>{o.name}</h1>
          <div className="full">{o.fullName}</div>
          {o.description ? <div className="desc">{o.description}</div> : null}
          <div className="org-masthead-chips">
            <span className="type-chip">
              <span className="dot" />
              {typeLabel}
            </span>
          </div>
        </div>
        <div className="founded">
          {o.foundedYear ? (
            <>
              Founded
              <b>{o.foundedYear}</b>
            </>
          ) : null}
          {o.hqCountry ? <span>HQ {o.hqCountry.toUpperCase()}</span> : null}
        </div>
      </div>

      <div
        className="org-detail-content"
        style={{ "--org-color": typeVar } as CSSProperties}
      >
        <Reveal as="div" className="org-stats">
          <div className="cell">
            <div className="k">
              {observers > 0 ? "Members and observers" : "Members"}
            </div>
            <div className="v">{o.memberCount}</div>
          </div>
          <div className="cell">
            <div className="k">Recorded here</div>
            <div className="v">{highlightedCount}</div>
          </div>
          {[
            ["Founding, recorded here", founding],
            ["Former members", formerMembers.length],
            ["Observers, recorded here", observers],
          ].map(([label, count]) =>
            count ? (
              <div className="cell" key={label}>
                <div className="k">{label}</div>
                <div className="v">{count}</div>
              </div>
            ) : null,
          )}
        </Reveal>

        <div className="intl-section-head">
          Membership map{" "}
          <span>
            {isComplete
              ? `${highlightedCount} members as of ${checkedOn}`
              : `${highlightedCount} of ${o.memberCount} ${membersNoun} recorded here`}
          </span>
        </div>
        {!isComplete ? (
          <p className="org-map-note">
            Civica has checked {highlightedCount} of {o.memberCount}{" "}
            {membersNoun} so far. A hatched country is not recorded here; it may still be a
            member.
          </p>
        ) : null}
        <Reveal as="div" className="intl-panel intl-panel--map">
          {/* One picture to assistive technology, announced from here because
              an image may not contain links. The drawing's links serve the
              pointer only; the member list below holds them for everyone. */}
          <div
            role="img"
            className="sr-only"
            aria-labelledby="organization-membership-map-title organization-membership-map-description"
          >
            <span id="organization-membership-map-title">{membershipMapTitle}</span>
            <span id="organization-membership-map-description">{membershipMapDescription}</span>
          </div>
          <svg
            viewBox="0 100 2000 800"
            preserveAspectRatio="xMidYMid meet"
            className="org-mini-map"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <pattern
                id="organization-not-recorded"
                width="14"
                height="14"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="14" height="14" fill="var(--color-surface-tertiary)" />
                <line
                  y2="14"
                  stroke="var(--color-text-muted)"
                  strokeWidth="4"
                  strokeOpacity="0.6"
                />
              </pattern>
            </defs>
            {mapLoaded
              ? mapPaths.map((p, i) => {
                  const isMember = !!(p.id && memberIds.has(p.id));
                  const member = p.id ? memberById.get(p.id) : undefined;
                  return (
                    <MapCountry key={i} member={member}>
                      <path
                        d={p.d}
                        data-id={p.id || undefined}
                        className={isMember ? "member" : ""}
                        style={{
                          fill: isMember ? typeVar : absentFill,
                          stroke: "var(--color-surface-primary)",
                          strokeWidth: 0.6,
                          opacity: isMember ? 0.9 : isComplete ? 0.4 : 1,
                        }}
                      />
                    </MapCountry>
                  );
                })
              : Object.entries(WORLD_PATHS).map(([id, data]) => {
                  const isMember = memberIds.has(id);
                  const member = memberById.get(id);
                  return (
                    <MapCountry key={id} member={member}>
                      <path
                        d={data.d}
                        style={{
                          fill: isMember ? typeVar : absentFill,
                          stroke: "var(--color-surface-primary)",
                          strokeWidth: 0.6,
                          opacity: isMember ? 0.9 : isComplete ? 0.4 : 1,
                        }}
                      />
                    </MapCountry>
                  );
                })}
            <g className="org-map-markers">
              {markerMembers.map((m) => (
                <circle
                  key={m.id}
                  data-id={m.id}
                  cx={m.x}
                  cy={m.y}
                  r={8}
                  className="member-marker"
                  style={{
                    fill: typeVar,
                    stroke: "var(--color-surface-primary)",
                    strokeWidth: 3,
                    cursor: "default",
                  }}
                />
              ))}
            </g>
          </svg>
          <ul className="org-map-legend">
            <li>
              <span className="org-map-legend__member" aria-hidden="true" />
              {observers > 0 ? "Member or observer" : "Member"}
            </li>
            <li>
              <span
                className={
                  isComplete
                    ? "org-map-legend__absent"
                    : "org-map-legend__absent org-map-legend__absent--unknown"
                }
                aria-hidden="true"
              />
              {absentLabel}
            </li>
          </ul>
        </Reveal>

        {isComplete ? (
        <>
        <div className="intl-section-head">
          Regional distribution <span>share of members</span>
        </div>
        <Reveal
          as="div"
          className="org-region-grid"
          style={
            {
              "--org-region-cols":
                regionOrder.filter((r) => regionCounts.get(r)).length || 1,
            } as CSSProperties
          }
        >
          {regionOrder.map((r) => {
            const ct = regionCounts.get(r);
            if (!ct) return null;
            const pct = Math.round((ct / totalMembers) * 100);
            return (
              <div key={r} className="org-region-card">
                <div className="org-region-label">{r}</div>
                <div className="org-region-value">
                  {ct} <span>&middot; {pct}%</span>
                </div>
                <div className="org-region-bar">
                  <div
                    style={{
                      width: `${pct}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </Reveal>
        </>
        ) : null}

        <div className="intl-section-head">
          {observers > 0 ? "Members and observers" : "Members"}
          {isComplete ? "" : " recorded here"}{" "}
          <span>
            by join year where recorded
            {formerMembers.length > 0
              ? ` · ${formerMembers.length} no longer members`
              : ""}
          </span>
        </div>
        <Reveal
          as="div"
          className="intl-mem-list intl-mem-list--org"
        >
          <div className="intl-mem-group">
            {sortedMembers.map((m) => {
              const role = (m.role ?? "").toLowerCase();
              const isP5 = o.type === "un" && role === "permanent";
              // ATL-012 — status/endYear render as an explicit "Withdrawn"
              // badge and a joinYear–endYear range, never silently as a
              // present-tense member.
              const isHistorical = m.status === "withdrawn";
              const badgeParts: string[] = [];
              if (isP5) badgeParts.push("P5");
              else if (m.role) badgeParts.push(m.role);
              if (isHistorical) badgeParts.push("Withdrawn");
              const badgeClass = [
                "role-badge",
                role === "founding" ? "founding" : "",
                isP5 ? "p5" : "",
                role === "observer" ? "observer" : "",
                isHistorical ? "historical" : "",
              ]
                .filter(Boolean)
                .join(" ");
              const yearLabel =
                isHistorical && m.endYear
                  ? `${m.joinYear ?? "—"}–${m.endYear}`
                  : (m.joinYear ?? "—");
              const rowClass = `intl-mem-row${isHistorical ? " intl-mem-row--historical" : ""}`;
              const rowContent = (
                <>
                  <span className="dot" style={{ background: typeVar }} />
                  <span className="name">
                    {m.name}
                    <span className="full">
                      {m.region} &middot; {m.id.toUpperCase()}
                    </span>
                  </span>
                  <span className="year">{yearLabel}</span>
                  {badgeParts.length > 0 ? (
                    <span className={badgeClass}>{badgeParts.join(" · ")}</span>
                  ) : null}
                </>
              );
              return m.inAtlas ? (
                <Link
                  key={m.id}
                  href={`/country/${m.slug}`}
                  className={rowClass}
                >
                  {rowContent}
                </Link>
              ) : (
                <div key={m.id} className={`${rowClass} intl-mem-row--static`}>
                  {rowContent}
                </div>
              );
            })}
          </div>
        </Reveal>

        <div className="org-section-source source-note">
          {detail.membershipSource.release ? (
            <SourceDot
              source={detail.membershipSource.release.sourceId}
              retrievedAt={detail.membershipSource.retrievedAt}
            />
          ) : null}
          <span>
            {isComplete
              ? `Every member as of ${checkedOn} is listed. `
              : `${highlightedCount} of ${o.memberCount} ${membersNoun} recorded here; an absent country may still be a member. `}
            Source:{" "}
            <a
              href={detail.membershipSource.url}
              target="_blank"
              rel="noreferrer"
            >
              {detail.membershipSource.label}
            </a>
            {" · retrieved "}
            <time dateTime={detail.membershipSource.retrievedAt}>
              {checkedOn}
            </time>
            {" · "}
            {detail.membershipSource.license}.
          </span>
        </div>
        <ResearchVisualizationDisclosure
          title={`${o.name} membership map`}
          description="The highlighted map is a geographic index of the roster. The member list above is its text equivalent."
          sources={[
            {
              id: detail.membershipSource.release?.sourceId,
              label: detail.membershipSource.label,
              href: detail.membershipSource.url,
              retrievedAt: detail.membershipSource.retrievedAt,
              upstreamVintage: detail.membershipSource.vintage,
            },
          ]}
          missingData={
            isComplete
              ? "This roster names every member as of its check date; unmapped microstates are represented by markers when coordinates are available."
              : "This roster is partial. An absent country is not a non-membership claim, and no regional share is calculated from it."
          }
          dataAccess={{
            kind: "withheld",
            reason:
              "Publisher roster terms permit factual reference but not public redistribution of the compiled membership rows.",
          }}
        />
      </div>
    </>
  );
}
