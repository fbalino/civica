import { Button } from "@/components/editorial/Button";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { EmptyState } from "@/components/editorial/Notice";
import { PageHeader } from "@/components/PageHeader";
import { ConstitutionFooter } from "./ConstitutionFooter";

/** The Explorer page of a country whose constitution is not indexed. */
export function ConstitutionNotOnFile({ countryName, indexedCount }: { countryName: string; indexedCount: number }) {
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Constitutions", href: "/constitution" }, { label: countryName }]} title="No constitution on file" />
      <EditorialPage width="full">
        <EmptyState
          title={`Civica does not have the text of ${countryName}’s constitution.`}
          action={
            <Button href="/constitution" variant="secondary">
              See the constitutions on file
            </Button>
          }
        >
          <p>Civica shows the {indexedCount} texts that the Constitute Project supplies, and this one is not among them. That says nothing about whether the country has one.</p>
        </EmptyState>
        <ConstitutionFooter />
      </EditorialPage>
    </>
  );
}
