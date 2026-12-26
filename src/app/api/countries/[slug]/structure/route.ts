import { NextResponse } from "next/server";
import { getGivenHierarchy } from "@/lib/db/queries-officeholders";
import { withCountryApiRoute } from "@/lib/api/country-route";
import { publicChamberComposition } from "@/lib/legislatures/chamber-view";
import {
  isUnlistedRosterOffice,
  publishedTermStartDate,
} from "@/lib/factbook/cabinet-roster";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return withCountryApiRoute(
    "api/countries/[slug]/structure",
    req,
    params,
    async ({ jurisdiction }) => {
      const {
        bodies,
        offices: allOffices,
        terms,
        heldOffices,
        compositions,
        remarks,
      } = await getGivenHierarchy(jurisdiction);
    // DAT-037: a roster title the latest CIA page no longer lists, with no
    // current holder, is historical rather than a vacant current office.
    const offices = allOffices.filter(
      (o) => !isUnlistedRosterOffice(o, heldOffices.has(o.id)),
    );

    return NextResponse.json({
      country: jurisdiction.name,
      bodies: bodies.map((b) => ({
        id: b.id,
        name: b.name,
        branch: b.branch,
        bodyType: b.bodyType,
        chamberType: b.chamberType,
        totalSeats: b.totalSeats,
        hierarchyLevel: b.hierarchyLevel,
        parentBodyId: b.parentBodyId ?? null,
        partyComposition:
          b.branch === "legislative"
            ? publicChamberComposition(compositions.get(b.id)).partyComposition
            : null,
      })),
      offices: offices.map((o) => ({
        id: o.id,
        bodyId: o.bodyId,
        name: o.name,
        officeType: o.officeType,
        reportsToOfficeId: o.reportsToOfficeId ?? null,
      })),
      currentTerms: terms.map((t) => ({
        term: {
          officeId: t.officeId,
          partyName: t.partyName,
          partyColor: t.partyColor,
          startDate: publishedTermStartDate(t.officeType, t.startDate),
          endDate: publishedTermStartDate(t.officeType, t.endDate),
        },
        person: {
          name: t.person.name,
          photoUrl: t.person.photoUrl,
          wikidataQid: t.person.wikidataQid,
        },
      })),
      // Whom the CIA names, and which names on record are left out and why, in the words of the country's page.
      remarks,
      parties: bodies.flatMap((b) =>
        publicChamberComposition(compositions.get(b.id)).parties.map((p) => ({
          bodyId: b.id,
          partyName: p.name,
          partyColor: p.color,
          seatCount: p.seats,
          isRulingCoalition: p.isRulingCoalition,
        })),
      ),
    });
    },
  );
}
