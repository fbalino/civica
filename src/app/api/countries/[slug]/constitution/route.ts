import { NextResponse } from "next/server";
import { getConstitution } from "@/lib/db/queries-constitution";
import { withCountryApiRoute } from "@/lib/api/country-route";
import { constitutionReaderPath } from "@/lib/constitution/slugs";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return withCountryApiRoute(
    "api/countries/[slug]/constitution",
    req,
    params,
    async ({ slug, jurisdiction }) => {
      const constitution = await getConstitution(jurisdiction.id);

      return NextResponse.json({
        country: jurisdiction.name,
        year: constitution?.year ?? null,
        yearUpdated: constitution?.yearUpdated ?? null,
        hasFullText: !!constitution?.fullTextHtml,
        constituteProjectId: constitution?.constituteProjectId ?? null,
        readerUrl: constitution ? constitutionReaderPath([slug]) : null,
        source: constitution
          ? {
              id: "constitute_project",
              name: "Constitute Project",
              license: "CC-BY-NC-3.0",
              termsUrl: "https://www.constituteproject.org/content/terms",
              access: "interactive-noncommercial-display-only",
              bulkExport: "blocked",
            }
          : null,
      });
    },
  );
}
