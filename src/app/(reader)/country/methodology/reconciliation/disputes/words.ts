/**
 * What the public disputes log says for the codes it is given: the name of a
 * fact, each side's publisher, and its value in the fact's own unit. Worked
 * out on the server, so the browser gets words and not the fact registry.
 */
import { sourceName } from "@/lib/factbook/reconcile/api";
import type { DisputeFactGroup, PublicDisputeRow } from "@/lib/db/queries-data-disputes";
import type { DisputeWords, SideWords } from "./word-types";
import { factFormat, factNumber, factTitle } from "@/lib/factbook/reconcile/fact-format";

type Side = PublicDisputeRow["factA"];

const GONE: SideWords = { publisher: "Record not kept", value: "No value", when: null };

/** A year after the one the conflict was raised in can only be a forecast. */
const yearWords = (year: number, raisedAt: string) => (year > Number(raisedAt.slice(0, 4)) ? `forecast for ${year}` : String(year));

export function sideWords(side: Side, factKey: string, raisedAt: string): SideWords {
  if (!side) return GONE;
  const year = side.factYear ?? (side.asOf ? Number(side.asOf.slice(0, 4)) : null);
  const number = factNumber({ factKey, factValue: side.factValue, factValueNumeric: side.factValueNumeric });
  return {
    publisher: sourceName(side.sourceId),
    value: number === null ? (side.factValue ?? "No value") : factFormat(factKey).value(number),
    when: year === null ? null : yearWords(year, raisedAt),
  };
}

/** By dispute id. */
export function disputeWords(groups: readonly DisputeFactGroup<PublicDisputeRow>[]): Record<string, DisputeWords> {
  return Object.fromEntries(
    groups.flatMap(({ members }) =>
      members.map((dispute) => [
        dispute.id,
        { fact: factTitle(dispute.factKey), a: sideWords(dispute.factA, dispute.factKey, dispute.createdAt), b: sideWords(dispute.factB, dispute.factKey, dispute.createdAt) },
      ]),
    ),
  );
}
