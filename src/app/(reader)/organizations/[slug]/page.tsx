import { notFound } from "next/navigation";
import {
  getOrganizationBySlug,
  ORG_TYPE_LABEL,
} from "@/lib/data/international-organizations";
import { loadAtlasCountries } from "@/lib/atlas/load-atlas-data";
import { OrgDetailPanel } from "@/components/atlas/OrgDetailPanel";
import { rosterMembers } from "@/components/atlas/organizations";
import { withOg } from "@/lib/og";
import { organizationRoster } from "@/lib/organizations/roster";
import "@/app/styles/routes/politics.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const org = getOrganizationBySlug(slug);
  if (!org) return { title: "Organization Not Found" };
  const title = `${org.name} — ${ORG_TYPE_LABEL[org.type]}`;
  const description = `${org.fullName}: ${ORG_TYPE_LABEL[org.type].toLowerCase()} profile with ${
    organizationRoster(org.id).coverage === "complete"
      ? "its full member list, membership map, and regional breakdown"
      : "the member countries recorded so far and their source"
  } on Civica Atlas.`;
  return {
    title,
    description,
    alternates: {
      canonical: `https://civicaatlas.org/organizations/${org.slug}`,
    },
    openGraph: withOg({
      title: `${title} · Civica Atlas`,
      description,
      url: `https://civicaatlas.org/organizations/${org.slug}`,
    }),
  };
}

export default async function OrgDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const organization = getOrganizationBySlug(slug);
  if (!organization) notFound();

  const roster = organizationRoster(organization.id);
  // The countries give each member its region; the roster alone says who belongs.
  const members = rosterMembers(roster, await loadAtlasCountries());
  return <OrgDetailPanel organization={organization} roster={roster} members={members} />;
}
