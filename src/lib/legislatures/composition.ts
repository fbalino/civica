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
 *
 * IPU Parline publishes the result of a vote. That result is the present
 * composition only where the vote filled the whole chamber and no later one has
 * been called. In any other case the seats won stand as a `LastResult`: what
 * a party won, with its date, and never what it holds.
 */

import { writtenDate } from "@/lib/country/dates";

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

/**
 * Below this share of its seats, a chamber renewed in parts has the result of
 * one part on record. The importer draws the same line (`ipu-composition.ts`).
 */
export const PARTIAL_RESULT_MAX_COVERAGE = 0.7;

const MEMBER_LIST_SOURCE_ID = "wikidata";
const ELECTION_SOURCE_ID = "ipu_parline";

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
  | "no_publisher"
  | "partial_renewal"
  | "partial_result_undated"
  | "newer_vote"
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
  /** The publisher's record of the rows. IPU Parline's names the day of the vote. */
  sourceUrl?: string | null;
  wikidataQid?: string | null;
}

/** Seats of a chamber that nobody holds, by the source's own words. */
export interface VacantSeats {
  /** As counted by the source. Null where it says who is missing and not how many. */
  seats: number | null;
  /** The source's own words: "all seats of Turkish Cypriot members have remained vacant since 1964". */
  words: string;
  /** The seats the source says a majority needs. */
  majority: number | null;
}

/** What other records say of a chamber, without which its rows cannot be read. */
export interface ChamberContext<Row extends CompositionPartyRow> {
  /** Whether a vote fills the whole chamber or a part of it. Null when no source on record says. */
  renewal: "whole" | "part" | null;
  /** The source says that nobody votes for any member. */
  appointed: boolean;
  vacant: VacantSeats | null;
  /** Days or months of the votes for this chamber: held, or due with no result on record. */
  held: readonly string[];
  due: readonly string[];
  /** The latest stored election result of this chamber that names its publisher. */
  result: { votedOn: string; parties: readonly Row[] } | null;
}

/** The seats parties won in one vote, where who holds the chamber now is not on record. */
export interface LastResult<Row extends CompositionPartyRow> {
  /** The day of the vote. */
  votedOn: string;
  /**
   * `whole`: the vote filled the whole chamber. `part`: it filled these seats
   * and no others. `after`: it filled a part, and the source gives the whole
   * chamber as it stood afterwards.
   */
  covers: "whole" | "part" | "after";
  /** The seats the result lists. */
  seats: number;
  parties: Row[];
  /** A later vote for the same chamber, whose result is not on record. */
  newer: { date: string; held: boolean } | null;
  sourceRow: Row;
}

/**
 * `sourceRow` is a stored row that names the composition's source, or null
 * when no row does. A withheld composition keeps it: the reader must still
 * learn whose rows were left out.
 */
export type ChamberComposition<Row extends CompositionPartyRow> = {
  sourceRow: Row | null;
  /** The last vote's seats, where the seats held now are not on record. */
  last: LastResult<Row> | null;
  appointed: boolean;
  vacant: VacantSeats | null;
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
/** Of the result of a vote, which pages draw as such, with its date. */
const NOT_HELD = "so Civica does not show them as the seats held today.";

/** The one sentence said of seats by party that nobody has signed, on every page and in the API. */
export const NO_PUBLISHER = "The record names no publisher for this chamber’s seats by party, so Civica does not show them.";

const seatSum = (rows: readonly CompositionPartyRow[]) => rows.reduce((sum, row) => sum + row.seatCount, 0);

/** The day of the vote in the address of an IPU Parline election: ".../elections/JP-UC01-E20250720". */
export function voteDayOf(row: Pick<CompositionPartyRow, "sourceId" | "sourceUrl">): string | null {
  if (row.sourceId !== ELECTION_SOURCE_ID) return null;
  const [, year, month, day] = row.sourceUrl?.match(/-E(\d{4})(\d{2})(\d{2})$/) ?? [];
  return year ? `${year}-${month}-${day}` : null;
}

/** Runoffs and repeats belong to the vote before them. */
const SAME_VOTE_DAYS = 120;
const isLater = (date: string, votedOn: string) =>
  Date.parse(date.padEnd(10, "-01").slice(0, 10)) - Date.parse(votedOn) > SAME_VOTE_DAYS * 86_400_000;

const NO_CONTEXT = { renewal: null, appointed: false, vacant: null, held: [], due: [], result: null } as const;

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

const monthOf = (date: string) => writtenDate(date.slice(0, 7));

function lastResult<Row extends CompositionPartyRow>(
  { votedOn, parties }: { votedOn: string; parties: readonly Row[] },
  totalSeats: number,
  { renewal, held, due }: Pick<ChamberContext<Row>, "renewal" | "held" | "due">,
): LastResult<Row> | null {
  const seats = seatSum(parties);
  if (seats === 0 || (totalSeats > 0 && seats > totalSeats * (1 + CHAMBER_SIZE_TOLERANCE))) return null;
  const covers = renewal !== "part" ? "whole" : seats < totalSeats * PARTIAL_RESULT_MAX_COVERAGE ? "part" : "after";
  const latest = (dates: readonly string[]) => dates.filter((date) => isLater(date, votedOn)).toSorted().at(-1);
  const [since, expected] = [latest(held), latest(due)];
  return {
    votedOn,
    covers,
    seats,
    parties: [...parties],
    newer: expected && (!since || expected > since) ? { date: expected, held: false } : since ? { date: since, held: true } : null,
    sourceRow: parties[0],
  };
}

/** Why the result of a vote is not the composition of the chamber today. */
function overtaken<Row extends CompositionPartyRow>(
  rows: readonly Row[],
  totalSeats: number,
  context: ChamberContext<Row>,
): { code: CompositionWithheldCode; reason: string; last: LastResult<Row> | null } | null {
  if (rows[0]?.sourceId !== ELECTION_SOURCE_ID) return null;
  const votedOn = voteDayOf(rows[0]);
  const reported = seatSum(rows);
  const isSmall = reported < totalSeats * PARTIAL_RESULT_MAX_COVERAGE;
  if (isSmall && (context.renewal === null || (context.renewal === "part" && votedOn === null))) {
    return {
      code: "partial_result_undated",
      reason: `The source gives parties for ${reported} of ${totalSeats} seats, and no source on record says ${votedOn === null ? "when they were filled" : "whether the others were voted on"}, ${NOT_SHOWN}`,
      last: null,
    };
  }
  if (votedOn === null) return null;
  const last = lastResult({ votedOn, parties: rows }, totalSeats, context);
  if (last?.covers === "part") {
    return {
      code: "partial_renewal",
      reason: `This chamber is elected in parts. The source gives the ${reported} of its ${totalSeats} seats that were voted on in ${monthOf(votedOn)}, and who holds the others is not on record, ${NOT_HELD}`,
      last,
    };
  }
  if (last?.newer) {
    return {
      code: "newer_vote",
      reason: `The source gives the seats after the vote of ${monthOf(votedOn)}. ${last.newer.held ? `The chamber was elected again in ${monthOf(last.newer.date)}` : `A newer vote was due in ${monthOf(last.newer.date)}`}, and that result is not on record, ${NOT_HELD}`,
      last,
    };
  }
  return null;
}

function withheldReason(
  rows: readonly CompositionPartyRow[],
  totalSeats: number,
  sharedWithSisterChamber: boolean,
): { code: CompositionWithheldCode; reason: string } | null {
  if (rows.some((row) => row.sourceId === null)) return { code: "no_publisher", reason: NO_PUBLISHER };
  const reportedSeats = seatSum(rows);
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
  /** What other records say of each chamber, by its id. */
  contexts: ReadonlyMap<string, ChamberContext<Row>> = new Map(),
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
      const context: ChamberContext<Row> = contexts.get(body.id) ?? NO_CONTEXT;
      const { appointed, vacant } = context;
      const isSigned = bodyRows.some((row) => row.sourceId !== null);
      const reportedSeats = seatSum(bodyRows);
      // The size of a chamber is never worked out from rows nobody has signed.
      const totalSeats = body.totalSeats || (isSigned ? reportedSeats : 0);
      const stored = context.result && lastResult(context.result, totalSeats, context);
      const sourceRow = bodyRows.find((row) => row.sourceId) ?? null;
      if (bodyRows.length === 0) {
        return [body.id, { status: "not_recorded", totalSeats, parties: [], sourceRow: null, last: stored, appointed, vacant }];
      }
      const withheld = withheldReason(
        bodyRows,
        totalSeats,
        (chambersBySignature.get(signatureOf(body)!) ?? 0) > 1,
      );
      if (withheld) {
        return [body.id, { status: "withheld", ...withheld, totalSeats, parties: [], sourceRow, last: stored, appointed, vacant }];
      }
      const past = overtaken(bodyRows, totalSeats, context);
      if (past) {
        return [body.id, { status: "withheld", ...past, totalSeats, parties: [], sourceRow, appointed, vacant }];
      }
      return [body.id, { status: "reported", totalSeats, reportedSeats, parties: bodyRows, sourceRow, last: null, appointed, vacant }];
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
