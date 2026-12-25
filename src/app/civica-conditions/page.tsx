import type { Metadata } from "next";
import { ConditionsReleaseExplorer } from "@/components/conditions/ConditionsReleaseExplorer";
import { getConditionsPublicRelease } from "@/lib/db/queries-conditions";
import { getGovernanceEvidenceCountries } from "@/lib/db/queries-governance-evidence";
import { withOg } from "@/lib/og";
import { ResearchArtifactPolicyLinks } from "@/components/policy/ResearchArtifactPolicyLinks";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import "@/app/styles/routes/conditions.css";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179). An older release has its own cached page under /releases.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Civica Conditions — Material Conditions by Country",
  description:
    "Versioned source-native material indicators, with component years, provenance, and explicit coverage.",
  alternates: { canonical: "https://civicaatlas.org/civica-conditions" },
  openGraph: withOg({
    title: "Civica Conditions — Material Conditions by Country · Civica Atlas",
    description:
      "Versioned source-native material indicators, with component years, provenance, and explicit coverage.",
    url: "https://civicaatlas.org/civica-conditions",
  }),
};

export default async function CivicaConditionsPage() {
  const [release, states] = await Promise.all([
    readOrCredentialFreeFallback(
      () => getConditionsPublicRelease(),
      () => null,
    ),
    readOrCredentialFreeFallback(getGovernanceEvidenceCountries, () => []),
  ]);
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
