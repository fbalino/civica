import { NextResponse } from "next/server";
import {
  getDemocracyScores,
  getRegionalDemocracyComparison,
} from "@/lib/db/queries-democracy";
import { withCountryApiRoute } from "@/lib/api/country-route";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return withCountryApiRoute(
    "api/countries/[slug]/democracy",
    req,
    params,
    async ({ jurisdiction }) => {
      const scores = await getDemocracyScores(jurisdiction.id);
      const regional = await getRegionalDemocracyComparison(
        jurisdiction.id,
        scores.continent,
      );

      return NextResponse.json({
        country: jurisdiction.name,
        democracyIndex: scores.democracyIndex,
        freedomHouseFacts: scores.freedomHouseFacts,
        regionalComparison: regional,
      });
    },
  );
}
