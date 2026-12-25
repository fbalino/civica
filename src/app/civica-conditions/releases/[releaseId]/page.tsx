import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConditionsReleaseExplorer } from "@/components/conditions/ConditionsReleaseExplorer";
import { conditionsReleasePath } from "@/lib/conditions/public-release";
import { getConditionsPublicRelease } from "@/lib/db/queries-conditions";
import { getGovernanceEvidenceCountries } from "@/lib/db/queries-governance-evidence";
import { withOg } from "@/lib/og";
import { ResearchArtifactPolicyLinks } from "@/components/policy/ResearchArtifactPolicyLinks";
import { absoluteUrl } from "@/lib/site";
import "@/app/styles/routes/conditions.css";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179).
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ releaseId: string }[]> {
  return [];
}

type Props = { params: Promise<{ releaseId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const releaseId = decodeURIComponent((await params).releaseId);
  const title = `Civica Conditions Release ${releaseId}`;
  const description =
    "One immutable release of source-native material indicators, with component years, provenance, and explicit coverage.";
  const url = absoluteUrl(conditionsReleasePath(releaseId));
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: withOg({ title: `${title} · Civica Atlas`, description, url }),
  };
}

export default async function CivicaConditionsReleasePage({ params }: Props) {
  const releaseId = decodeURIComponent((await params).releaseId);
  const [release, states] = await Promise.all([
    getConditionsPublicRelease(releaseId),
    getGovernanceEvidenceCountries(),
  ]);
  if (!release) notFound();
  const continents = Object.fromEntries(states.map(({ slug, continent }) => [slug, continent]));
  return (
    <>
      <ConditionsReleaseExplorer release={release} continents={continents} />
      <div className="page">
        <ResearchArtifactPolicyLinks anchors={["known-limitations", "corrections"]} />
      </div>
    </>
  );
}
