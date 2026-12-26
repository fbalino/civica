import type { Metadata } from "next";
import Link from "next/link";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import { BarList } from "@/components/charts/distribution";
import { sourceLabel } from "@/lib/data/sources";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { withOg } from "@/lib/og";
import {
  RIGHTS_ARTIFACT_CLASSES,
  CODE_RIGHTS,
  RELEASE_MANIFEST_STATUS,
  ACCESS_VS_REUSE_BOUNDARY,
} from "@/lib/claims/reuse-rights";
import { PARLIAMENT_PHOTOS } from "@/lib/country/parliament-photos";
import {
  PRODUCT_RIGHTS,
  RELEASE_ARTIFACT_RIGHTS,
  RIGHTS_MANIFEST_PATH,
  RIGHTS_MANIFEST_VERSION,
  SOURCE_RIGHTS,
} from "@/lib/rights/manifest";
import { publisherLink } from "@/lib/rights/publisher-links";
import { Note } from "@/components/editorial/Notice";

export const metadata: Metadata = {
  title: "Licensing — Data & Code Reuse Terms",
  description:
    "How to reuse Civica Atlas data, sources, public API responses, and code — with the license posture for each upstream source, from public domain to publisher-restricted.",
  alternates: { canonical: "https://civicaatlas.org/licensing" },
  openGraph: withOg({
    title: "Licensing — Data & Code Reuse Terms · Civica Atlas",
    description:
      "How to reuse Civica Atlas data, sources, public API responses, and code, with the license posture for each upstream source.",
    url: "https://civicaatlas.org/licensing",
  }),
};

type PublicExport = (typeof SOURCE_RIGHTS)[number]["publicExport"];

/** The registry's own export states, as readers are told them. */
const EXPORT_WORDS: Record<PublicExport, string> = {
  allowed: "Exported",
  "pending-review": "Not exported: terms not reviewed yet",
  "non-commercial-only": "Not exported: non-commercial terms",
  blocked: "Not exported: redistribution not allowed",
};

const counts = Object.fromEntries(
  (Object.keys(EXPORT_WORDS) as PublicExport[]).map((state) => [state, SOURCE_RIGHTS.filter(({ publicExport }) => publicExport === state).length]),
) as Record<PublicExport, number>;

const PENDING = "PUBLISHER-TERMS-PENDING:";

/** "Publisher’s terms, not verified yet (open with attribution)". A verified license keeps its own name. */
function licenseWords({ licenseId }: (typeof SOURCE_RIGHTS)[number]): string {
  if (!licenseId.startsWith(PENDING)) return `${licenseId}, verified`;
  return `Publisher’s terms, not verified yet (${licenseId.slice(PENDING.length).replaceAll("-", " ")})`;
}

const SECTIONS: ReaderSidebarItem[] = [
  { id: "reuse", label: "How to reuse the data" },
  { id: "source-licenses", label: "By kind of artifact" },
  { id: "rights-manifest", label: "Source registry" },
  { id: "imagery", label: "Editorial images" },
  { id: "photographs", label: "Photographs" },
  { id: "code", label: "Repository" },
];

export default function LicensingPage() {
  return (
    <MethodologyLayout
      header={{
        title: "Licensing",
        breadcrumbs: [{ label: "About", href: "/about" }, { label: "Licensing" }],
        // PUBLIC_CLAIM: licensing.mixed-rights
        description: (
          <>
            Civica is a mixed-source reference atlas. Public-domain and CC0 data
            can generally be reused freely; publisher-restricted datasets remain
            governed by their original terms.
          </>
        ),
      }}
      items={SECTIONS}
    >
      <Note>
        This page is a practical reuse guide, not legal advice. Check the
        publisher terms attached to the value. If no terms appear there, find
        the source in the registry below. A citation or public page does not
        by itself grant reuse permission.
      </Note>

      <section id="reuse" className="editorial-section">
        <SectionHeader
          title="How to reuse Civica data"
          dek="Treat provenance as part of the data, not decoration."
        />

        {/* PUBLIC_CLAIM: licensing.access-vs-reuse */}
        <p>{ACCESS_VS_REUSE_BOUNDARY}</p>

        <ul>
          <li>
            Preserve source names, license labels, and freshness dates when you
            reuse data from a country, API, or index page.
          </li>
          <li>
            Cite Civica Atlas when reusing Civica Index, Civica Pulse, or
            reconciliation-derived outputs — citing is a request for credit, not
            a grant of reuse permission.
          </li>
          <li>
            Do not treat restricted upstream sources as open data just because
            they appear inside Civica.
          </li>
          <li>
            For the full live source list, see{" "}
            <Link href="/about#sources">Data sources</Link>.
          </li>
        </ul>
      </section>

      <section id="source-licenses" className="editorial-section">
        <SectionHeader
          title="Artifact-class license summary"
          dek="Civica keeps license and freshness metadata attached to source rows and reader-facing data points where that coverage exists today."
        />

        <DataTable
          caption="What may be reused, by kind of artifact"
          captionHidden
          narrow="stack"
          rows={RIGHTS_ARTIFACT_CLASSES}
          rowKey={(row) => row.id}
          columns={[
            { id: "artifact-class", label: "Artifact class", cell: (row) => row.label },
            { id: "current-permission-posture", label: "Current permission posture", cell: (row) => row.currentPermissionPosture },
            { id: "governing-basis", label: "Governing basis", cell: (row) => row.governingBasis },
            { id: "what-to-do", label: "What to do", cell: (row) => row.readerAction },
          ]}
        />
      </section>

      <section id="rights-manifest" className="editorial-section">
        <SectionHeader
          title="Source and export rights registry"
          dek={`Pending means the source stays out of public bulk downloads until its terms record is verified. Registry version ${RIGHTS_MANIFEST_VERSION}.`}
        />

        {/* PUBLIC_CLAIM: licensing.rights-manifest */}
        <p>{RELEASE_MANIFEST_STATUS.statement}</p>

        <p>
          The same registry is available as{" "}
          <a href={RIGHTS_MANIFEST_PATH}>machine-readable JSON</a>.
        </p>

        <BarList
          title={`${counts.allowed} of ${SOURCE_RIGHTS.length} sources are cleared for public export`}
          description="Sources by what Civica may publish in bulk. The rest are kept out of downloads."
          source={<>Civica rights registry {RIGHTS_MANIFEST_VERSION}. Counted by Civica.</>}
          measure="Sources"
          rowName="Public export"
          rows={(Object.keys(EXPORT_WORDS) as PublicExport[]).map((id) => ({ id, label: EXPORT_WORDS[id], value: counts[id] }))}
        />

        <Disclosure summary="Every source" meta={SOURCE_RIGHTS.length}>
        <DataTable
          caption="Every source, its license, and whether Civica may export it"
          captionHidden
          narrow="stack"
          rows={SOURCE_RIGHTS}
          rowKey={(source) => source.sourceId}
          columns={[
            { id: "source", label: "Source", cell: (source) => sourceLabel(source.sourceId) },
            { id: "license", label: "License or status", cell: licenseWords },
            { id: "export", label: "Public export", cell: (source) => EXPORT_WORDS[source.publicExport] },
            {
              id: "publisher",
              label: "Publisher",
              cell: (source) => {
                const publisher = publisherLink(source);
                return (
                  <a href={publisher.href} target="_blank" rel="noopener noreferrer">
                    {publisher.label}
                  </a>
                );
              },
            },
          ]}
        />
        </Disclosure>

        <Disclosure summary={<h3>Bulk export decisions</h3>} meta={PRODUCT_RIGHTS.length}>
        <DataTable
          caption="What each product may publish"
          captionHidden
          narrow="stack"
          rows={PRODUCT_RIGHTS}
          rowKey={(product) => product.productId}
          columns={[
            { id: "product", label: "Product", cell: (product) => product.routeOrArtifact },
            { id: "status", label: "Status", cell: (product) => product.publicBulkExport },
            { id: "reason", label: "Reason", cell: (product) => product.reason },
          ]}
        />
        </Disclosure>

        <Disclosure summary={<h3>Checked artifacts</h3>} meta={RELEASE_ARTIFACT_RIGHTS.length}>
        <DataTable
          caption="What each release distributes"
          captionHidden
          narrow="stack"
          rows={RELEASE_ARTIFACT_RIGHTS}
          rowKey={(artifact) => `${artifact.releaseId}:${artifact.artifactPath}`}
          columns={[
            { id: "release", label: "Release", cell: (artifact) => artifact.releaseId },
            { id: "artifact", label: "Artifact", cell: (artifact) => artifact.artifactPath },
            { id: "distributed", label: "Distributed", cell: (artifact) => artifact.publicDistribution },
            { id: "excluded-payloads", label: "Excluded payloads", cell: (artifact) => artifact.excludedSourcePayloads.join(", ") },
          ]}
        />
        </Disclosure>
      </section>

      <section id="imagery" className="editorial-section">
        <SectionHeader
          title="Editorial images"
          dek="Civica's engravings and photographic treatments are AI-assisted editorial images, not documentary photographs or source evidence."
        />

        {/* PUBLIC_CLAIM: licensing.imagery-policy */}
        <p>
          Civica publishes antique-style scenes of named landmarks or landscapes
          for most countries and territories, and a limited trial set of
          full-color treatments of them. Country pages do not show these
          pictures: their header is drawn from data. Landing-page engravings use
          broader civic and archival motifs. All are AI-assisted
          editorial images. They are not documentary photographs, source
          evidence, or claims about what a place currently looks like. Each
          surface links back to this section. The{" "}
          <a href="#photographs">photographs of parliament buildings</a> are
          not among them.
        </p>

        <h3>How the imagery is made</h3>
        <p>
          Assets are produced with AI image-generation tooling (Codex-driven
          generation), exported as source images, then converted to release WebP
          before being committed. Existing country files use exact 3:2
          dimensions and pass the checked format, size, caption, pair, and
          color-state gate. See{" "}
          <a
            href="https://github.com/fbalino/civica/blob/main/public/engravings/README.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            public/engravings/README.md
          </a>{" "}
          for the current format and workflow.
        </p>

        <h3>What is and isn&apos;t retained</h3>
        <p>
          The{" "}
          <a
            href="https://github.com/fbalino/civica/blob/main/src/lib/illustrations/illustration-manifest.generated.json"
            target="_blank"
            rel="noopener noreferrer"
          >
            <code>civica-editorial-illustration-manifest/v1</code>
          </a>{" "}
          covers every published engraving with its route, intended subject,
          caption, light/dark partner, dimensions, hash, rights note, and QA
          state. Historical generation records remain incomplete: the launch
          sessions did not retain prompt text, reference imagery, model version,
          or seed. Assets created or replaced going forward retain that record.
          A Git capture date is not presented as a generation date.
        </p>

        <h3>Review and correction</h3>
        <p>
          Automated checks cover inventory, hashes, exact pairing, captions,
          format, dimensions, file bounds, color policy, manifest drift, and
          raw-file release risk. Human visual review of what each engraving
          depicts and whether its caption correctly names the landmark is being
          strengthened over time; it is not yet complete or independently
          audited. If you notice a wrong landmark, an inaccurate caption, or
          anything else off about an engraving, use the{" "}
          <Link href="/contact">contact form</Link> and we will investigate and
          correct it.
        </p>

        <h3>Reuse rights</h3>
        <p>
          Display of these editorial images on Civica Atlas is authorized by
          Civica. Civica does not currently grant a separate license for
          third-party reuse of editorial imagery outside the site; provenance
          and legal review of this imagery is pending. Contact us before reusing
          an image anywhere else.
        </p>
      </section>

      <section id="photographs" className="editorial-section">
        <SectionHeader
          title="Photographs of parliament buildings"
          dek="Real photographs by named authors, each under its own licence. They are not the editorial illustrations above."
        />

        <p>
          Country pages show the building a parliament sits in, under
          Legislature, for {PARLIAMENT_PHOTOS.length} places. The photographs
          come from Wikimedia Commons. Under each one stand its author, its
          licence and a link to its file there. Each is in the public domain or
          under CC0, Creative Commons Attribution or Attribution-ShareAlike.
        </p>
        <p>
          Civica serves resized copies, and has cut some to a shorter shape.
          They are not retouched or recolored. A copy of a ShareAlike photograph
          is shared under the same licence as the original. To reuse a
          photograph, take it from its Wikimedia Commons page and follow the
          licence named there. A photograph shows a building on the day it was
          taken and is not evidence of who sits in it now.
        </p>
      </section>

      <section id="code" className="editorial-section">
        <SectionHeader
          title="Repository"
          dek="Implementation details, issue tracking, and code reuse terms live with the public repository."
        />

        {/* PUBLIC_CLAIM: licensing.code-status */}
        <p>{CODE_RIGHTS.posture}</p>

        <p>
          The Civica repository is available on{" "}
          <a
            href={CODE_RIGHTS.repositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          . The root LICENSE and NOTICE are authoritative for code reuse and
          preserve separate contributor, dependency, generated-material, data,
          font, asset, and trademark rights.
        </p>
      </section>

      <footer className="editorial-footer-nav">
        <Link href="/about#sources">Data sources</Link>
        <Link href="/api-docs">API documentation</Link>
        <Link href="/contact">Contact the editors</Link>
      </footer>
    </MethodologyLayout>
  );
}
