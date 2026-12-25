/**
 * One invented electorate, counted under each family of electoral rules. The
 * seats in the diagrams are results of these functions, never typed in, so the
 * pictures stay true to the rule they explain.
 */

export const PARTIES = ["A", "B", "C"] as const;
export type Party = (typeof PARTIES)[number];
export type Tally = Readonly<Record<Party, number>>;

/** Votes in one single-member district, and how many of C's voters rank B second. The rest rank A. */
interface District {
  votes: Tally;
  cToB: number;
}

const district = (A: number, B: number, C: number, cToB: number): District => ({ votes: { A, B, C }, cToB });

/** Ten districts of 100 voters. C is strong in one place and thin everywhere else. */
export const DISTRICTS: readonly District[] = [
  district(45, 35, 20, 14),
  district(46, 36, 18, 12),
  district(48, 30, 22, 15),
  district(44, 38, 18, 13),
  district(47, 33, 20, 14),
  district(52, 28, 20, 14),
  district(36, 47, 17, 12),
  district(38, 44, 18, 12),
  district(34, 48, 18, 12),
  district(30, 11, 59, 40),
];

export const add = (tallies: readonly Tally[]): Tally => ({
  A: tallies.reduce((sum, { A }) => sum + A, 0),
  B: tallies.reduce((sum, { B }) => sum + B, 0),
  C: tallies.reduce((sum, { C }) => sum + C, 0),
});

export const VOTES = add(DISTRICTS.map(({ votes }) => votes));

export const total = (tally: Tally) => tally.A + tally.B + tally.C;

export const leader = (tally: Tally): Party => PARTIES.reduce((best, party) => (tally[party] > tally[best] ? party : best));

/** Whoever has the most votes, as a tally of one seat or of a whole district magnitude. */
export const winnerTakes = (tally: Tally, seats = 1): Tally => {
  const winner = leader(tally);
  return { A: 0, B: 0, C: 0, [winner]: seats };
};

export interface FinalCount {
  first: Tally;
  /** Null when somebody had more than half of the first count. */
  final: Tally | null;
  winner: Party;
}

/**
 * A district decided by a majority: last place drops out and its voters move to
 * their second choice. With three parties a run-off and a ranked count give the
 * same final pair, as long as voters keep their preferences.
 */
export function majorityCount({ votes, cToB }: District): FinalCount {
  const half = total(votes) / 2;
  if (votes[leader(votes)] > half) return { first: votes, final: null, winner: leader(votes) };
  const final = { A: votes.A + (votes.C - cToB), B: votes.B + cToB, C: 0 };
  return { first: votes, final, winner: leader(final) };
}

export interface Award {
  party: Party;
  /** 1 for a party's first seat, 2 for its second. */
  nth: number;
  quotient: number;
}

/** Seats one at a time to the highest average: votes divided by 1, 3, 5 (Sainte-Laguë). */
export function highestAverages(votes: Tally, seats: number): Award[] {
  return PARTIES.flatMap((party) =>
    Array.from({ length: seats }, (_, i) => ({ party, nth: i + 1, quotient: votes[party] / (2 * i + 1) })),
  )
    .sort((a, b) => b.quotient - a.quotient)
    .slice(0, seats);
}

export const countAwards = (awards: readonly Award[]): Tally =>
  add(awards.map(({ party }) => ({ A: 0, B: 0, C: 0, [party]: 1 })));

/** Neighbouring districts joined into larger ones. */
export const joinDistricts = (size: number): Tally[] =>
  Array.from({ length: DISTRICTS.length / size }, (_, i) => add(DISTRICTS.slice(i * size, (i + 1) * size).map(({ votes }) => votes)));

export type ElectoralRule = "plurality" | "two-round" | "ranked" | "list" | "mixed-compensatory" | "mixed-parallel" | "block";

export const SEATS = 10;

/** Five district seats and five list seats, with or without compensation. */
export function mixedCount(compensate: boolean): { districts: Tally[]; local: Tally; list: Tally } {
  const districts = joinDistricts(2);
  const local = add(districts.map((votes) => winnerTakes(votes)));
  if (!compensate) return { districts, local, list: countAwards(highestAverages(VOTES, SEATS / 2)) };
  const due = countAwards(highestAverages(VOTES, SEATS));
  return { districts, local, list: { A: due.A - local.A, B: due.B - local.B, C: due.C - local.C } };
}

export function seatsUnder(rule: ElectoralRule): Tally {
  switch (rule) {
    case "plurality":
      return add(DISTRICTS.map(({ votes }) => winnerTakes(votes)));
    case "two-round":
    case "ranked":
      return add(DISTRICTS.map((each) => winnerTakes({ A: 0, B: 0, C: 0, [majorityCount(each).winner]: 1 })));
    case "list":
      return countAwards(highestAverages(VOTES, SEATS));
    case "block":
      return add(joinDistricts(5).map((votes) => winnerTakes(votes, 5)));
    case "mixed-compensatory":
    case "mixed-parallel": {
      const { local, list } = mixedCount(rule === "mixed-compensatory");
      return add([local, list]);
    }
  }
}
