/**
 * Figures for articles in The Record. Each draws numbers its article already
 * states, so the article is the source and says so. An MDX file places one by
 * its name.
 */
import { BarList } from "@/components/charts/distribution";
import { SeatBar } from "@/components/charts/power";
import { CHART_PARTY } from "@/lib/charts";

const STATED = "Figures as stated in this article.";

/** what-makes-a-constitution-last */
export function ConstitutionsAdopted() {
  return (
    <BarList
      title="The Dominican Republic has adopted 39 constitutions, more than any other country"
      description="National constitutions adopted, for the five countries named here."
      source={STATED}
      notes="The counts start at different dates: the Dominican Republic’s in 1844, Thailand’s in 1932."
      measure="Constitutions"
      rowName="Country"
      rows={[
        { id: "dominican-republic", label: "Dominican Republic", value: 39, href: "/country/dominican-republic" },
        { id: "venezuela", label: "Venezuela", value: 26, href: "/country/venezuela" },
        { id: "haiti", label: "Haiti", value: 24, href: "/country/haiti" },
        { id: "ecuador", label: "Ecuador", value: 20, href: "/country/ecuador" },
        { id: "thailand", label: "Thailand", value: 20, href: "/country/thailand" },
      ]}
    />
  );
}

/** why-the-voting-system-is-the-whole-game */
export function VotesAndSeats() {
  return (
    <BarList
      title="UKIP won more than twice the SNP’s votes and 55 fewer seats"
      description="Seats in the 650-member House of Commons after the 2015 general election."
      source={STATED}
      measure="Seats"
      rowName="Party and its share of the national vote"
      rows={[
        { id: "snp", label: "SNP, under 5% of the vote", value: 56 },
        { id: "ukip", label: "UKIP, 12.6% of the vote", value: 1 },
      ]}
    />
  );
}

/** The left red, the centre yellow and the far right blue, as French results are drawn. */
const [BLUE, YELLOW, RED] = CHART_PARTY;

/** who-actually-runs-a-country */
export function AssemblyOfThree() {
  return (
    <SeatBar
      title="No bloc in the 2024 National Assembly came near a majority"
      description="Seats after the snap election of 2024, by bloc."
      source={STATED}
      majority="New Popular Front holds 180, 289 needed"
      notes="“Others” is what the three blocs leave of the 577 seats."
      chamber={{
        id: "assembly-2024",
        name: "National Assembly",
        total: 577,
        parties: [
          { id: "nfp", name: "New Popular Front", seats: 180, color: RED },
          { id: "centre", name: "Macron’s bloc", seats: 159, color: YELLOW },
          { id: "rn", name: "National Rally", seats: 142, color: BLUE },
          { id: "others", name: "Others", seats: 96, remainder: true },
        ],
      }}
    />
  );
}
