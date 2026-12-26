import type { ReactNode } from "react";

import { IntentLink } from "@/components/IntentLink";

import { DataTable } from "@/components/editorial/DataTable";
import { FigureSection } from "@/components/editorial/FigureSection";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { Unfold } from "@/components/almanac/Unfold";
import { InfoNote } from "@/components/sources/InfoNote";
import { membershipFinding } from "@/lib/country/data-findings";
import { capital } from "@/lib/text/case";
import { inSentence } from "@/lib/text/place-in-sentence";
import type { CountryOrganizationsData, OrgMembershipDetail } from "@/lib/db/queries-organizations";

/** Where the Almanac prints the Factbook's own, longer list. `every-place.test.ts` holds the page to it. */
export const FACTBOOK_MEMBERSHIPS = "government--international-organisations";

interface FactbookOrganizationsProps {
  slug: string;
  countryName: string;
  /** Null when the read failed, which is not the same as no memberships. */
  data: CountryOrganizationsData | null;
  /** The numbered notes of the lists, in one line. */
  source: ReactNode;
}

const KIND: Readonly<Record<string, string>> = {
  un: "United Nations",
  security: "Security",
  regional: "Regional",
  trade: "Trade and economy",
  cultural: "Language and culture",
  other: "Other",
};
const KIND_ORDER = Object.keys(KIND);

// Curated, encyclopedic one-line scope notes keyed by the DB org slug. These
// are factual reference descriptions (the same register as the descriptions
// already shipping on /organizations) — NOT generated values. An org without
// an entry simply renders no scope line.
const ORG_DESCRIPTIONS: Record<string, string> = {
  "united-nations":
    "Global intergovernmental body for peace, security, human rights, and development.",
  "un-security-council":
    "The 15-member Council charged with maintaining international peace and security.",
  who: "UN specialised agency directing and coordinating international public health.",
  unesco:
    "UN agency for cooperation in education, science, culture, and communication.",
  iaea: "UN-affiliated agency promoting peaceful nuclear use and safeguarding against proliferation.",
  nato: "Transatlantic military alliance founded on collective defence.",
  "european-union":
    "Political and economic union of European states with a single market.",
  eurozone:
    "The bloc of EU states that have adopted the euro as their currency.",
  "council-of-europe":
    "Pan-European body upholding human rights, democracy, and the rule of law.",
  oas: "Forum of the states of the Americas for democracy, human rights, and security.",
  "arab-league":
    "Regional organisation of Arab states in the Middle East and Africa.",
  commonwealth:
    "Voluntary association of states, most of them once part of the British Empire.",
  brics: "Group of emerging economies that coordinate on finance and trade.",
  asean: "Political and economic union of Southeast Asian states.",
  "african-union":
    "Continental union of African states for political and economic integration.",
  ecowas: "Regional economic and political bloc of West African states.",
  gcc: "Regional union of Arab states bordering the Persian Gulf.",
  wto: "Global body that regulates and facilitates international trade.",
  imf: "International organisation that promotes monetary cooperation and financial stability.",
  oecd: "Forum of market economies coordinating economic and social policy.",
  g7: "Forum of seven major advanced economies coordinating global economic policy.",
  "world-bank": "Lender to governments for development, and publisher of statistics on them.",
  g20: "Forum of major advanced and emerging economies for international economic cooperation.",
  "la-francophonie":
    "Organisation of states and governments that share the French language.",
};

const yearOf = (date: string | null): number | null => {
  const year = date ? new Date(date).getUTCFullYear() : NaN;
  return Number.isNaN(year) ? null : year;
};

/** "Founding", "Permanent member of the Council", or that it is over. */
function standing({ orgType, role, status, disputed }: OrgMembershipDetail): string {
  const said = role ? (orgType === "un" && role.toLowerCase() === "permanent" ? "Permanent (P5)" : capital(role.toLowerCase())) : null;
  return [status === "current" ? (said ?? "Member") : capital(status), status === "current" ? null : said, disputed ? "disputed" : null].filter(Boolean).join(", ");
}

/** A currency area has no seat, whatever country the record files it under. */
const WITHOUT_SEAT: ReadonlySet<string> = new Set(["eurozone"]);

export function FactbookOrganizations({ slug, countryName, data, source }: FactbookOrganizationsProps) {
  const place = inSentence(countryName);
  if (data === null) {
    return (
      <Notice tone="warning">
        International memberships are temporarily unavailable. That does not mean that {place} belongs to no organizations.
      </Notice>
    );
  }
  const { memberships } = data;
  const seats = data.hostsOrgs.filter(({ slug }) => !WITHOUT_SEAT.has(slug));
  if (memberships.length === 0) {
    return (
      <EmptyState title={`No sourced record of the organizations ${place} belongs to is on file yet.`}>
        <p>That does not mean that it belongs to none.</p>
      </EmptyState>
    );
  }

  const kindOf = ({ orgType }: OrgMembershipDetail) => (KIND_ORDER.includes(orgType) ? orgType : "other");
  const current = memberships.filter(({ status }) => status === "current");
  const rows = [...memberships].sort(
    (a, b) => Number(a.status !== "current") - Number(b.status !== "current") || KIND_ORDER.indexOf(kindOf(a)) - KIND_ORDER.indexOf(kindOf(b)) || a.orgName.localeCompare(b.orgName),
  );

  const hasUnRoster = memberships.some((m) => m.sourceId === null);
  return (
    <FigureSection
      wide
      title={membershipFinding(countryName, current.length, current.filter(({ role }) => role?.toLowerCase() === "founding").length)}
      notes={
        <>
          {seats.length > 0 ? (
            <p>
              Seats on record here:{" "}
              {seats.map(({ slug, name }, i) => (
                <span key={slug}>{i > 0 ? ", " : ""}<IntentLink href={`/organizations/${slug}`}>{name}</IntentLink></span>
              ))}
              .
            </p>
          ) : null}
          <p>
            Civica’s audited membership rosters cover a curated set of international organizations, so absence from this table does not imply non-membership. The CIA World Factbook’s broader list is{" "}
            <IntentLink href={`/country/${slug}#${FACTBOOK_MEMBERSHIPS}`}>in the Almanac</IntentLink>.
          </p>
        </>
      }
      source={
        hasUnRoster ? (
          <div className="source-line-bar">
            {source}
            <InfoNote label="About these lists">
              <p>United Nations membership is compiled directly from the official UN list of member states.</p>
            </InfoNote>
          </div>
        ) : (
          source
        )
      }
    >
      <Unfold when="narrow" closedLabel={`Show the ${rows.length} ${rows.length === 1 ? "organization" : "organizations"}`} openLabel="Fold the organizations">
        <DataTable
          caption={`International organizations of ${countryName}`}
          captionHidden
          narrow="stack"
          rows={rows}
          rowKey={(m) => m.orgId}
          columns={[
            {
              id: "organization",
              label: "Organization",
              sortValue: (m) => m.orgName,
              cell: (m) => (
                <>
                  {m.orgSlug ? <IntentLink href={`/organizations/${m.orgSlug}`}>{m.orgName}</IntentLink> : m.orgName}
                  {m.orgFullName && m.orgFullName !== m.orgName ? <span className="data-more">{m.orgFullName}</span> : null}
                </>
              ),
            },
            { id: "purpose", label: "What it does", priority: 3, cell: (m) => ORG_DESCRIPTIONS[m.orgSlug] ?? null },
            { id: "kind", label: "Kind", priority: 2, sortValue: (m) => KIND_ORDER.indexOf(kindOf(m)), cell: (m) => KIND[kindOf(m)] },
            {
              id: "since",
              label: "Since",
              numeric: true,
              sortValue: (m) => yearOf(m.joinDate),
              cell: (m) => {
                const [from, to] = [yearOf(m.joinDate), yearOf(m.endDate)];
                return from === null ? null : to === null ? from : `${from}–${to}`;
              },
            },
            { id: "standing", label: "Standing", cell: standing },
            {
              id: "source",
              label: "Source",
              priority: 2,
              cell: (m) => (
                <a href={m.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Member list of ${m.orgName}`}>
                  Member list
                </a>
              ),
            },
          ]}
        />
      </Unfold>
    </FigureSection>
  );
}
