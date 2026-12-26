import { DataTable } from "@/components/editorial/DataTable";
import { FigureSection } from "@/components/editorial/FigureSection";
import type { CountryFile } from "@/lib/country/downloads";
import { inSentence } from "@/lib/text/place-in-sentence";

/** The files behind this page. Every one leaves out what its publisher does not let Civica pass on, and says so. */
export function CountryDownloads({ countryName, files }: { countryName: string; files: readonly CountryFile[] }) {
  return (
    <FigureSection
      title={`Downloads for ${inSentence(countryName)}`}
      notes={<p>Reuse permissions are governed by each underlying publisher (<a href="/licensing#rights-manifest">rights manifest</a>); legislative seat distributions are excluded from bulk exports while publisher reuse terms remain under review.</p>}
    >
      <DataTable
        caption={`Downloads for ${countryName}`}
        captionHidden
        narrow="stack"
        rows={files}
        rowKey={({ name }) => name}
        columns={[
          { id: "file", label: "File", cell: ({ name }) => name },
          { id: "holds", label: "What it holds", cell: ({ holds }) => holds },
          {
            id: "format",
            label: "Format",
            cell: ({ name, links }) => (
              <span className="data-formats">
                {links.map(([format, href]) => <a key={format} href={href} download aria-label={`${name} as ${format}`}>{format}</a>)}
              </span>
            ),
          },
        ]}
      />
    </FigureSection>
  );
}
