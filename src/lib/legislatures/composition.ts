/**
 * `chamber-composition/v1`: decides whether stored party rows can be shown as
 * a chamber's current composition. Every surface (country page, /compare,
 * /parties, the public APIs) reads party seats through this one rule.
 *
 * A composition is either reported exactly as the source gives it or withheld
 * whole, with a plain reason. Seats are never rescaled to fit the chamber.
 *
 * Why withholding is needed: `scripts/sync-wikidata-parties.ts` falls back to
 * counting every person Wikidata links to a parliament without an end date.
 * That count includes long-dead members and vanished parties, sometimes covers
 * the whole parliament rather than one chamber, and can list one party several
 * times. Austria's 60-seat Federal Council arrives as 7,701 seats that way.
 */

/**
 * How far party seats may exceed the recorded chamber size and still count as
 * current: 5%. Overhang seats produce small excesses (New Zealand 2023: 123
 * members, 120 recorded). Every larger excess in the stored rows is a member
 * list or a size mismatch.
 */
export const CHAMBER_SIZE_TOLERANCE = 0.05;

/**
 * A Wikidata composition counts people, not seats. Below this share of the
 * chamber it is a list of the members Wikidata happens to describe, so its
 * party split says nothing reliable about the chamber.
 */
export const MEMBER_LIST_MIN_COVERAGE = 0.8;

const MEMBER_LIST_SOURCE_ID = "wikidata";

/**
 * Parties that ended before any current legislature was elected. One of these
 * among "current" rows proves the rows describe past members. Dates are the
 * dissolution dates on the linked Wikidata items, checked 2026-12-25.
 */
const DISSOLVED_PARTIES = [
  { name: "communist party of the soviet union", qid: "Q79854", ended: 1991 },
  { name: "nazi party", qid: "Q7320", ended: 1945 },
  {
    name: "french section of the workers' international",
    qid: "Q1332068",
    ended: 1969,
  },
] as const;

export type CompositionWithheldCode =
  | "past_members_included"
  | "exceeds_chamber_size"
  | "covers_whole_parliament"
  | "party_listed_twice"
  | "partial_member_list";

export interface CompositionBody {
  id: string;
  jurisdictionId: string;
  totalSeats: number | null;
}

export interface CompositionPartyRow {
  bodyId: string;
  partyName: string;
  seatCount: number;
  /** `sources.id` of the composition run, or null for unsourced legacy rows. */
  sourceId: string | null;
  wikidataQid?: string | null;
}

/**
 * `sourceRow` is a stored row that names the composition's source, or null
 * when no row does. A withheld composition keeps it: the reader must still
 * learn whose rows were left out.
 */
export type ChamberComposition<Row extends CompositionPartyRow> = {
  sourceRow: Row | null;
} & (
  | {
      status: "reported";
      /** Recorded chamber size, or the party-seat sum when none is recorded. */
      totalSeats: number;
      reportedSeats: number;
      parties: Row[];
    }
  | {
      status: "withheld";
      code: CompositionWithheldCode;
      /** One plain sentence, ready to show to a reader. */
      reason: string;
      totalSeats: number;
      parties: [];
    }
  | { status: "not_recorded"; totalSeats: number; parties: [] }
);

const NOT_SHOWN = "so Civica does not show seats by party.";

function partyKey(name: string): string {
  return name.normalize("NFKC").toLocaleLowerCase("en").replace(/\s+/g, " ").trim();
}

function isDissolvedParty(row: CompositionPartyRow): boolean {
  const key = partyKey(row.partyName);
  return DISSOLVED_PARTIES.some((party) =>
    row.wikidataQid ? party.qid === row.wikidataQid : party.name === key,
  );
}

/** The same parties with the same counts, whatever the row order. */
function compositionSignature(rows: readonly CompositionPartyRow[]): string {
  return rows
    .map((row) => `${partyKey(row.partyName)}:${row.seatCount}`)
    .sort()
    .join("|");
}

function withheldReason(
  rows: readonly CompositionPartyRow[],
  totalSeats: number,
  sharedWithSisterChamber: boolean,
): { code: CompositionWithheldCode; reason: string } | null {
  const reportedSeats = rows.reduce((sum, row) => sum + row.seatCount, 0);
  const isMemberList = rows.some((row) => row.sourceId === MEMBER_LIST_SOURCE_ID);
  const exceedsSize = reportedSeats > totalSeats * (1 + CHAMBER_SIZE_TOLERANCE);

  if (rows.some(isDissolvedParty) || (exceedsSize && isMemberList)) {
    return {
      code: "past_members_included",
      reason: `The source lists past and present members together, ${NOT_SHOWN}`,
    };
  }
  if (exceedsSize) {
    return {
      code: "exceeds_chamber_size",
      reason: `The source's party seats add up to ${reportedSeats}, but this chamber is recorded with ${totalSeats} seats, ${NOT_SHOWN}`,
    };
  }
  if (sharedWithSisterChamber) {
    return {
      code: "covers_whole_parliament",
      reason: `The source gives one party count for the whole parliament, not for this chamber, ${NOT_SHOWN}`,
    };
  }
  if (new Set(rows.map((row) => partyKey(row.partyName))).size < rows.length) {
    return {
      code: "party_listed_twice",
      reason: `The source lists the same party more than once for this chamber, ${NOT_SHOWN}`,
    };
  }
  if (isMemberList && reportedSeats < totalSeats * MEMBER_LIST_MIN_COVERAGE) {
    return {
      code: "partial_member_list",
      reason: `The source names a party for only ${reportedSeats} of ${totalSeats} members, ${NOT_SHOWN}`,
    };
  }
  return null;
}

/**
 * Resolve every given chamber. Pass all legislative bodies of a jurisdiction
 * together: two chambers carrying identical rows can only be recognised as one
 * parliament-wide count when both are present.
 */
export function resolveChamberCompositions<Row extends CompositionPartyRow>(
  bodies: readonly CompositionBody[],
  rows: readonly Row[],
): Map<string, ChamberComposition<Row>> {
  const rowsByBody = new Map<string, Row[]>();
  for (const row of rows) {
    const bucket = rowsByBody.get(row.bodyId);
    if (bucket) bucket.push(row);
    else rowsByBody.set(row.bodyId, [row]);
  }

  const chambersBySignature = new Map<string, number>();
  const signatureOf = (body: CompositionBody) => {
    const bodyRows = rowsByBody.get(body.id);
    return bodyRows
      ? `${body.jurisdictionId}|${compositionSignature(bodyRows)}`
      : null;
  };
  for (const body of bodies) {
    const signature = signatureOf(body);
    if (signature) {
      chambersBySignature.set(
        signature,
        (chambersBySignature.get(signature) ?? 0) + 1,
      );
    }
  }

  return new Map(
    bodies.map((body): [string, ChamberComposition<Row>] => {
      const bodyRows = rowsByBody.get(body.id) ?? [];
      const reportedSeats = bodyRows.reduce((sum, row) => sum + row.seatCount, 0);
      const totalSeats = body.totalSeats || reportedSeats;
      if (bodyRows.length === 0) {
        return [
          body.id,
          { status: "not_recorded", totalSeats, parties: [], sourceRow: null },
        ];
      }
      const sourceRow = bodyRows.find((row) => row.sourceId) ?? null;
      const withheld = withheldReason(
        bodyRows,
        totalSeats,
        (chambersBySignature.get(signatureOf(body)!) ?? 0) > 1,
      );
      if (withheld) {
        return [
          body.id,
          {
            status: "withheld",
            ...withheld,
            totalSeats,
            parties: [],
            sourceRow,
          },
        ];
      }
      return [
        body.id,
        {
          status: "reported",
          totalSeats,
          reportedSeats,
          parties: bodyRows,
          sourceRow,
        },
      ];
    }),
  );
}

/**
 * The number party shares are measured against: the chamber's recorded size,
 * or the party-seat sum in the few chambers with overhang seats, so shares
 * never add up to more than 100%.
 */
export function seatShareBase(totalSeats: number, reportedSeats: number): number {
  return Math.max(totalSeats, reportedSeats);
}

export type RecordedCoalitionStatus = "in_government" | "not_recorded";

/**
 * `legislature_parties.is_ruling_coalition` defaults to false and no import
 * ever records "in opposition", so only `true` carries information. Anything
 * else is unknown and is never presented as opposition.
 */
export function recordedCoalitionStatus(
  isRulingCoalition: boolean | null | undefined,
): RecordedCoalitionStatus {
  return isRulingCoalition === true ? "in_government" : "not_recorded";
}
