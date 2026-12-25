import type { ElectoralRule } from "@/components/charts/power";
import type { SystemKey } from "@/lib/elections/electoral-systems";

export interface SystemCopy {
  key: SystemKey;
  /** As a sentence names it: "First past the post". */
  name: string;
  tab: string;
  /** The rules drawn for it. */
  rules: readonly ElectoralRule[];
  /** What the diagrams do not say. */
  about: string;
  advantages: readonly string[];
  tradeOffs: readonly string[];
}

/*
 * Grounded in the ACE Electoral Knowledge Network and International IDEA's
 * Electoral System Design handbook. General patterns, not findings about a country.
 */
export const SYSTEMS: readonly SystemCopy[] = [
  {
    key: "pr",
    name: "Proportional representation from lists",
    tab: "Proportional",
    rules: ["list"],
    about:
      "Voters choose a party list. Seats follow the share of the vote, usually above a threshold of 3 to 5 percent. It is often found with several parties in the chamber and governments of more than one party, though thresholds and the size of districts change that.",
    advantages: ["A party’s seats stay close to its share of the vote", "Few votes elect nobody", "Smaller parties are represented"],
    tradeOffs: ["Forming a government can take longer", "No single member answers to one place", "Small parties can hold the balance"],
  },
  {
    key: "fptp",
    name: "First past the post",
    tab: "First past the post",
    rules: ["plurality"],
    about:
      "One seat to a district, and the most votes wins it, with or without half. Votes for anyone else elect nobody, so a party’s share of the seats can lie far from its share of the votes. Where its voters live matters as much as how many there are.",
    advantages: ["Simple to vote and to count", "One member for each place", "A single party more often has a majority"],
    tradeOffs: ["Many votes elect nobody", "Seats can depart from the national vote", "Whoever draws the districts has influence", "Parties spread thinly win little"],
  },
  {
    key: "mixed",
    name: "Mixed systems",
    tab: "Mixed",
    rules: ["mixed-compensatory", "mixed-parallel"],
    about:
      "Some seats are won in districts and others come from party lists. What matters is whether the lists make up for the districts. In mixed-member proportional they do, and the whole chamber follows the vote. In parallel voting the two are counted apart, and it follows only in part.",
    advantages: ["A local member and a party list", "Voters can split their two votes", "Compensating lists bring the chamber close to the vote"],
    tradeOffs: ["Harder to explain", "Parallel counting is only partly proportional", "Making up the difference can need extra seats"],
  },
  {
    key: "trs",
    name: "Two rounds",
    tab: "Two rounds",
    rules: ["two-round"],
    about:
      "Where nobody has more than half, the leading candidates meet again, days or weeks later. Best known from presidential elections; some legislatures use it district by district.",
    advantages: ["Most winners have a majority in the last round", "Parties can make alliances between rounds", "A clear choice at the end"],
    tradeOffs: ["Two elections cost more", "Fewer people may vote the second time", "A popular second choice can fall in the first round"],
  },
  {
    key: "ranked",
    name: "Ranked ballots",
    tab: "Ranked",
    rules: ["ranked"],
    about:
      "Voters number the candidates. The alternative vote uses the ranking to find a majority in a district with one seat. The single transferable vote uses it in districts with several seats, where the result comes close to proportional.",
    advantages: ["Voters can back a favourite and still count", "A winner needs broad support", "Less reason to vote tactically"],
    tradeOffs: ["Counting takes longer", "Voters are asked for more", "Large districts loosen the tie to one place"],
  },
  {
    key: "other",
    name: "Other systems",
    tab: "Other",
    rules: ["block"],
    about:
      "The block vote gives voters as many votes as there are seats in the district. Under the single non-transferable vote they have one vote, and the leading candidates take the seats, so parties must judge how many to put forward. IPU Parline also has a group for rules that fit none of these.",
    advantages: ["Voters choose people, not only parties", "One vote among several seats can let organized minorities in"],
    tradeOffs: ["Results are hard to foresee", "The block vote can hand one party everything", "Candidates of one party compete with each other"],
  },
];
