import { EditorialPage } from "@/components/editorial/EditorialPage";
import { Button } from "@/components/editorial/Button";
import { EmptyState } from "@/components/editorial/Notice";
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
    <EditorialPage width="full">
      <header className="constitution-page-header">
        <h1 className="editorial-page-title">No constitution on file</h1>
      </header>
      <EmptyState
        title={`We don’t yet have a full-text constitution for ${countryName}.`}
        action={
          <Button href="/constitution" variant="secondary">
          Browse indexed constitutions
        </Button>
        }
      >
        <p>
          Civica indexes {indexedCount} of the world&apos;s constitutions, drawn
          from the Constitute Project.
        </p>
      </EmptyState>
      <ConstitutionFooter />
    </EditorialPage>
  );
}
