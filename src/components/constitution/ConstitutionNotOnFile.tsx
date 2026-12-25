import Link from "next/link";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { ConstitutionFooter } from "./ConstitutionFooter";

/** The Explorer page of a country whose constitution is not indexed. */
export function ConstitutionNotOnFile({
  countryName,
  indexedCount,
}: {
  countryName: string;
  indexedCount: number;
}) {
  return (
    <EditorialPage width="reference">
      <header className="constitution-page-header">
        <div className="constitution-page-eyebrow">Constitutions</div>
        <h1 className="editorial-page-title">No constitution on file</h1>
      </header>
      <div className="constitution-empty-state">
        <p>
          We don&apos;t yet have a full-text constitution for {countryName}.
          Civica indexes {indexedCount} of the world&apos;s constitutions,
          drawn from the Constitute Project.
        </p>
        <Link href="/constitution" className="btn btn--secondary">
          Browse indexed constitutions
        </Link>
      </div>
      <ConstitutionFooter />
    </EditorialPage>
  );
}
