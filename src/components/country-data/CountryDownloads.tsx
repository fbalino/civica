import { DataTable } from "@/components/editorial/DataTable";
import { FigureSection } from "@/components/editorial/FigureSection";
import type { CountryFile } from "@/lib/country/downloads";
import { inSentence } from "@/lib/text/place-in-sentence";

/** The files behind this page. Every one leaves out what its publisher does not let Civica pass on, and says so. */
export function CountryDownloads({ countryName, files }: { countryName: string; files: readonly CountryFile[] }) {
  return (
    <FigureSection
      title={`What is on record about ${inSentence(countryName)}, to take away`}
      notes={<p>Free to read. What you may do with the data depends on each publisher: see <a href="/licensing#rights-manifest">the terms by source</a>. Seats by party are not among the files until their publishers’ terms are settled.</p>}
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
