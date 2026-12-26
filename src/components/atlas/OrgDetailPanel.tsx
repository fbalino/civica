import Link from "next/link";
import { IntentLink } from "@/components/IntentLink";

import { MembershipMap } from "@/components/charts/world";
import { PageHeader } from "@/components/PageHeader";
import { SourceDot } from "@/components/SourceDot";
import { InfoNote } from "@/components/sources/InfoNote";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Popover } from "@/components/editorial/Popover";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import type { Organization } from "@/lib/data/international-organizations";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { MAP_COUNTRIES } from "@/lib/jurisdictions/map-countries";
import type { OrganizationRoster } from "@/lib/organizations/roster";
import { OrgMembers } from "./OrgMembers";
import { OrganizationsNav } from "./OrganizationsNav";
import { listedMember, membersByRegion, membershipNote, NO_REGION, type OrgMember } from "./org-members";
import { countryName, nounOf, ORG_KIND, ORGANIZATIONS_BY_KIND } from "./organizations";

/** The part of the map to open on, where every member is in it. */
const VIEW: Record<string, "africa" | "asia" | "europe" | "oceania"> = { Africa: "africa", Asia: "asia", Europe: "europe", Oceania: "oceania" };

/** One finding a list can support: a complete one says where the members are, a partial one how many it names. */
function finding(current: readonly OrgMember[], complete: boolean, published: number, noun: string): string {
  if (!complete) return `${current.length} of ${published} ${noun} are listed here`;
  const [[region, largest]] = membersByRegion(current);
  if (region === NO_REGION) return `All ${current.length} ${noun} are listed here`;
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
  const noun = nounOf(members);
  const checkedOn = formatPublicDate(source.retrievedAt, "long");
  const seat = countryName(hqCountry);
  const regions = new Set(currentMembers.map(({ region }) => region));
  const siblings = ORGANIZATIONS_BY_KIND.find((kind) => kind.type === type)!.organizations.filter((other) => other.slug !== slug);
  const Capital = noun === "members" ? "Members" : "Members and observers";
  const sources = (
    <>
      Source: <a href={source.url}>{source.label}</a> ({source.license}).{" "}
      {source.release ? <SourceDot source={source.release.sourceId} retrievedAt={source.retrievedAt} upstreamVintage={source.vintage} /> : null}
    </>
  );
  const aboutSource = (
    <p>
      Retrieved <time dateTime={source.retrievedAt}>{checkedOn}</time>. The list is not offered as a download: see the{" "}
      <a href="/licensing#rights-manifest">source-rights policy</a>.
    </p>
  );
  const list = <OrgMembers current={currentMembers.map(listedMember)} former={formerMembers.map(listedMember)} complete={complete} noun={noun} />;
  const map = (
    <MembershipMap
      headingLevel={complete ? 2 : 3}
      lead={complete}
      arrival={complete ? "on-load" : undefined}
      title={complete ? finding(currentMembers, complete, memberCount, noun) : `Listed ${noun}`}
      description={
        complete
          ? `The list was complete on ${checkedOn}, so a country without color is not a member.`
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
      source={sources}
      about={aboutSource}
    />
  );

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
          <StatPair label={Capital} value={memberCount} note={complete ? `on ${formatPublicDate(source.retrievedAt, "long")}` : undefined} />
          <StatPair label="Founded" value={foundedYear} />
          {seat ? <StatPair label="Headquarters" value={<IntentLink href={`/country/${seat.slug}`}>{seat.name}</IntentLink>} /> : null}
          <StatPair label="Kind" value={ORG_KIND[type]} />
        </StatPairs>

        {complete ? (
          <>
            <section className="politics-section politics-section--figure">{map}</section>
            <section className="politics-section">
              <SectionHeader title={Capital} dek="By region, with the year each joined, where known." />
              {list}
            </section>
          </>
        ) : (
          // A map of a partial list is mostly hatching, so the names it does hold come first.
          <section className="politics-section politics-section--lead">
            <SectionHeader title={finding(currentMembers, complete, memberCount, noun)} dek="A country that is not listed may still be a member, so no shares are calculated." />
            {list}
            <div className="politics-source source-line-bar">
              <span>{sources}</span>
              <InfoNote label="About this list">{aboutSource}</InfoNote>
            </div>
            <Disclosure summary="The same list on a map">{map}</Disclosure>
          </section>
        )}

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
