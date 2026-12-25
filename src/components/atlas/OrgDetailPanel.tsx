import Link from "next/link";

import { MembershipMap } from "@/components/charts/world";
import { PageHeader } from "@/components/PageHeader";
import { SourceDot } from "@/components/SourceDot";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { Popover } from "@/components/editorial/Popover";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import type { Organization } from "@/lib/data/international-organizations";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { MAP_COUNTRIES } from "@/lib/jurisdictions/map-countries";
import type { OrganizationRoster } from "@/lib/organizations/roster";
import { OrgMembers } from "./OrgMembers";
import { OrganizationsNav } from "./OrganizationsNav";
import { countryName, membersByRegion, membershipNote, NO_REGION, ORG_KIND, ORGANIZATIONS_BY_KIND, type OrgMember } from "./organizations";

/** The part of the map to open on, where every member is in it. */
const VIEW: Record<string, "africa" | "asia" | "europe" | "oceania"> = { Africa: "africa", Asia: "asia", Europe: "europe", Oceania: "oceania" };

/** One finding a list can support: a complete one says where the members are, a partial one how many it names. */
function finding(current: readonly OrgMember[], complete: boolean, published: number, noun: string): string {
  if (!complete) return `This map is not complete: ${current.length} of ${published} ${noun} are on record`;
  const [[region, largest]] = membersByRegion(current);
  if (region === NO_REGION) return `All ${current.length} ${noun} are on record here`;
  return largest.length === current.length
    ? `All ${current.length} ${noun} are in ${region === "Americas" ? "the Americas" : region}`
    : `${largest.length} of the ${current.length} ${noun} are in ${region === "Americas" ? "the Americas" : region}, more than in any other region`;
}

/** One organization: what it is, who belongs to it, and how sure that list is. */
export function OrgDetailPanel({ organization, roster, members }: { organization: Organization; roster: OrganizationRoster; members: readonly OrgMember[] }) {
  const { slug, name, fullName, description, type, foundedYear, hqCountry } = organization;
  const { coverage, memberCount, source } = roster;
  const complete = coverage === "complete";
  const currentMembers = members.filter(({ status }) => status === "current");
  const formerMembers = members.filter(({ status }) => status === "withdrawn");
  // The Francophonie's published total counts observers, so its list does.
  const noun = currentMembers.some(({ role }) => role === "observer") ? "members and observers" : "members";
  const checkedOn = formatPublicDate(source.retrievedAt, "long");
  const seat = countryName(hqCountry);
  const regions = new Set(currentMembers.map(({ region }) => region));
  const siblings = ORGANIZATIONS_BY_KIND.find((kind) => kind.type === type)!.organizations.filter((other) => other.slug !== slug);
  const Capital = noun === "members" ? "Members" : "Members and observers";

  return (
    <>
      <PageHeader
        title={name}
        display={name.length <= 8}
        breadcrumbs={[{ label: "Organizations", href: "/organizations" }, { label: name }]}
        description={
          <>
            {fullName === name ? null : `${fullName}. `}
            {description}
          </>
        }
      >
        <Popover label="Other organizations" trigger="Other organizations" triggerClassName="btn btn--secondary btn--sm" href="/organizations">
          <OrganizationsNav selected={slug} />
        </Popover>
      </PageHeader>
      <div className="page politics">
        <StatPairs>
          <StatPair label={Capital} value={memberCount} note={complete ? `on ${formatPublicDate(source.retrievedAt, "short")}` : `${currentMembers.length} listed here`} />
          <StatPair label="Founded" value={foundedYear} />
          {seat ? <StatPair label="Headquarters" value={<Link href={`/country/${seat.slug}`}>{seat.name}</Link>} /> : null}
          <StatPair label="Kind" value={ORG_KIND[type]} />
        </StatPairs>

        <section className="politics-section politics-section--figure">
          <MembershipMap
            headingLevel={2}
            lead
            arrival="on-load"
            title={finding(currentMembers, complete, memberCount, noun)}
            description={
              complete
                ? `The list names every member on ${checkedOn}, so a country that is not coloured is not a member. Select a country to read it.`
                : "Select a country to read it."
            }
            countries={MAP_COUNTRIES}
            scopeLabel="Sovereign states"
            noun={noun}
            roster={{
              coverage: complete ? "complete" : "partial",
              publishedCount: memberCount,
              members: currentMembers.map((member) => ({ iso3: member.id.toUpperCase(), note: membershipNote(member) || undefined })),
            }}
            defaultView={regions.size === 1 ? VIEW[[...regions][0]] : undefined}
            source={
              <>
                Source: <a href={source.url}>{source.label}</a>, retrieved <time dateTime={source.retrievedAt}>{checkedOn}</time>. {source.license}. The list is not offered as a download: see the{" "}
                <a href="/licensing#rights-manifest">source-rights policy</a>.{" "}
                {source.release ? <SourceDot source={source.release.sourceId} retrievedAt={source.retrievedAt} upstreamVintage={source.vintage} /> : null}
              </>
            }
          />
        </section>

        <section className="politics-section">
          <SectionHeader
            title={complete ? Capital : `${Capital} listed here`}
            dek={
              complete
                ? "By region, with the year each joined where the record has it."
                : `Civica has checked ${currentMembers.length} of ${memberCount} ${noun} so far. A country that is not listed may still be a member, so nothing here is counted as a share.`
            }
          />
          <OrgMembers current={currentMembers} former={formerMembers} complete={complete} noun={noun} />
        </section>

        {siblings.length > 0 ? (
          <nav className="politics-aside" aria-label={`More: ${ORG_KIND[type]}`}>
            <h2>{ORG_KIND[type]}</h2>
            <ul className="org-siblings">
              {siblings.map((other) => (
                <li key={other.slug}>
                  <Link href={`/organizations/${other.slug}`} prefetch={false}>
                    {other.name}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/organizations">All organizations</Link>
          </nav>
        ) : null}
      </div>
    </>
  );
}
