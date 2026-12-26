import { NextResponse } from "next/server";
import { getGivenLeaders } from "@/lib/db/queries-officeholders";
import { withCountryApiRoute } from "@/lib/api/country-route";
import { publishedTermStartDate } from "@/lib/factbook/cabinet-roster";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return withCountryApiRoute(
    "api/countries/[slug]/leaders",
    req,
    params,
    async ({ jurisdiction }) => {
      const { given: rawLeaders, remarks } =
        await getGivenLeaders(jurisdiction);

      // Deduplicate: group by person and post, keep the term with the earliest
      // start date. One title can stand for both of the two highest posts, each
      // taken on a day of its own.
      const seen = new Map<string, (typeof rawLeaders)[number]>();
      for (const l of rawLeaders) {
        const key = `${l.personName}::${l.officeType}::${l.officeName}`;
        const existing = seen.get(key);
        if (!existing) {
          seen.set(key, l);
        } else if (l.isCurrent && !existing.isCurrent) {
          seen.set(key, l);
        } else if (
          l.isCurrent === existing.isCurrent &&
          l.startDate &&
          existing.startDate &&
          l.startDate < existing.startDate
        ) {
          seen.set(key, { ...l, endDate: existing.endDate });
        }
      }
      // DAT-037: roster offices are undated listings; a stored date on one is
      // not a tenure date and is never published.
      const leaders = Array.from(seen.values()).map((leader) => ({
        ...leader,
        startDate: publishedTermStartDate(leader.officeType, leader.startDate),
        endDate: publishedTermStartDate(leader.officeType, leader.endDate),
      }));

      return NextResponse.json({
        country: jurisdiction.name,
        leaders,
        // Whom the CIA names, and which names on record are left out and why, in the words of the country's page.
        remarks,
      });
    },
  );
}
