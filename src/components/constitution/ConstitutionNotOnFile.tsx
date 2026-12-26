import { Button } from "@/components/editorial/Button";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { EmptyState } from "@/components/editorial/Notice";
import { PageHeader } from "@/components/PageHeader";
import { ConstitutionFooter } from "./ConstitutionFooter";

/** The Explorer page of a country whose constitution is not indexed. */
export function ConstitutionNotOnFile({ countryName, indexedCount }: { countryName: string; indexedCount: number }) {
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Constitutions", href: "/constitution" }, { label: countryName }]} title="No constitution text" />
      <EditorialPage width="full">
        <EmptyState
          title={`Civica does not have the text of ${countryName}’s constitution.`}
          action={
            <Button href="/constitution" variant="secondary">
              See all constitutions
            </Button>
          }
        >
          <p>Civica shows the {indexedCount} texts supplied by the Constitute Project, and this one is not among them, although the country may well have a constitution.</p>
        </EmptyState>
        <ConstitutionFooter />
      </EditorialPage>
    </>
  );
}
