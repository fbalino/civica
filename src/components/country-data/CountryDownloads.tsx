import { DataTable } from "@/components/editorial/DataTable";
import { FigureSection } from "@/components/editorial/FigureSection";

/** The files behind this page. Every one leaves out what its publisher does not let Civica pass on, and says so. */
export function CountryDownloads({ slug, countryName }: { slug: string; countryName: string }) {
  const at = `/api/countries/${encodeURIComponent(slug)}`;
  const files = [
    { name: "Facts", holds: "One value for each fact, with its source, year, and terms, and the figures not chosen.", links: [["CSV", `${at}/export?format=csv&as_of=live`], ["JSON", `${at}/export?format=json&as_of=live`]] },
    { name: "Governance evidence", holds: "The estimates of one year with their ranges, and a link to each publisher’s file.", links: [["JSON", `/api/governance-evidence/${encodeURIComponent(slug)}`]] },
    { name: "Indicator history", holds: "Every year of the series Civica may pass on. The JSON names the ones it may not.", links: [["CSV", `${at}/indicator-history?format=csv`], ["JSON", `${at}/indicator-history?format=json`]] },
    { name: "Officeholders", holds: "Current and former, with the dates on record.", links: [["JSON", `${at}/leaders`]] },
  ] as const;
  return (
    <FigureSection
      title={`What is on record about ${countryName}, to take away`}
      notes={<p>Free to read. What you may do with the data depends on each publisher: see <a href="/licensing#rights-manifest">the terms by source</a>.</p>}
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
