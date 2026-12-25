/**
 * What the public disputes log says for the records it is given: the name of a
 * fact, each side's publisher and value in the fact's own unit, the figure the
 * site shows, and why a conflict was raised. Worked out on the server, so the
 * browser gets words and not the fact registry.
 */
import { sourceName } from "@/lib/factbook/reconcile/api";
import type { DisputeFactGroup, PublicDisputeRow } from "@/lib/db/queries-data-disputes";
import { factFormat, factNumber, factTitle } from "@/lib/factbook/reconcile/fact-format";
import { publisherWords } from "@/lib/factbook/reconcile/reader-language";
import type { FactRow, ResolverOutput } from "@/lib/factbook/reconcile/types";
import { capital } from "@/lib/text/case";
import type { DisputeWords, SideWords } from "./word-types";

type Side = PublicDisputeRow["factA"];
/** The resolver's records for the facts on this page, by jurisdiction and fact. */
export type CanonicalFacts = Readonly<Record<string, Readonly<Record<string, ResolverOutput>>>>;

const GONE: SideWords = { publisher: "Record not kept", said: "a record that is no longer kept", value: "No value", when: null, shown: false };

const named = (sourceId: string) => publisherWords(sourceId, sourceName(sourceId));
const publisherIn = (sourceId: string) => named(sourceId).said;

/** A stored value as this fact is written. Text that carries its own unit or year stays as printed. */
function valueIn(factKey: string, value: string | null, numeric: number | null): string {
  if (value !== null && !/^-?\d+(\.\d+)?$/.test(value.trim())) {
    const number = numeric === null ? null : factNumber({ factKey, factValue: value, factValueNumeric: numeric });
    return number === null ? value : factFormat(factKey).value(number);
  }
  const number = factNumber({ factKey, factValue: value, factValueNumeric: numeric });
  return number === null ? (value ?? "No value") : factFormat(factKey).value(number);
}

/** A record the resolver holds says itself whether it is a forecast. Without it, a year after the conflict was raised can only be one. */
export function sideWords(side: Side, factKey: string, raisedAt: string, output?: ResolverOutput): SideWords {
  if (!side) return GONE;
  const year = side.factYear ?? (side.asOf ? Number(side.asOf.slice(0, 4)) : null);
  const record = output?.all.find(({ id }) => id === side.id);
  const forecast = record ? record.valueType === "projected" : year !== null && year > Number(raisedAt.slice(0, 4));
  const { name, said } = named(side.sourceId);
  return {
    publisher: name,
    said,
    value: valueIn(factKey, side.factValue, side.factValueNumeric),
    when: year === null ? null : forecast ? `forecast for ${year}` : String(year),
    shown: output?.canonical?.id === side.id,
  };
}

/** The figure the site shows for the fact now, whoever took part in the dispute. */
export function shownWords(factKey: string, output: ResolverOutput | undefined): SideWords | null {
  const row: FactRow | null | undefined = output?.canonical;
  return row ? sideWords({ ...row, factUnit: row.factUnit ?? null }, factKey, row.retrievedAt, output) : null;
}

/* ── Why it was raised ──────────────────────────────────────────────── */

const MATERIAL = /^Material-error rejection: (.+) from ([a-z0-9_]+) differs from (.+) \(([a-z0-9_]+)\) beyond the per-fact threshold\.$/;
const ENVELOPE = /^Value out of plausibility envelope for fact-key '.+'\.$/;
const FIXED = /^Group A identity fact disagreement: '([^]*)' \(CIA\) vs '([^]*)' \(([a-z0-9_]+)\)\. CIA retained per methodology §[\d.]+\.$/;
const DESCRIPTION = /^Group C structural fact disagreement: CIA retained per methodology §[\d.]+; ([a-z0-9_]+) alternate value preserved for transparency\.$/;

/** The figures of the day a conflict was raised are kept only in the sentence the resolver wrote then. */
export function raisedWords({ description, disputeKind, factKey }: Pick<PublicDisputeRow, "description" | "disputeKind" | "factKey">): string | null {
  if (!description) return null;
  const material = description.match(MATERIAL);
  if (material) {
    const [, newer, newerSource, held, heldSource] = material;
    const print = (value: string) => valueIn(factKey, value, Number.isFinite(Number(value)) ? Number(value) : null);
    return `${capital(publisherIn(newerSource))} gave ${print(newer)} and ${publisherIn(heldSource)} ${print(held)}, further apart than the limit set for this fact.`;
  }
  if (ENVELOPE.test(description)) return "The figure was outside the range this fact can take.";
  const fixed = description.match(FIXED);
  if (fixed) return `The Factbook has “${fixed[1]}” and ${publisherIn(fixed[3])} “${fixed[2]}”. For fixed facts the Factbook’s record stays until a reviewer decides.`;
  const text = description.match(DESCRIPTION);
  if (text) return `${capital(publisherIn(text[1]))} describes this another way. For descriptions the Factbook’s wording stays, and the other is kept beside it.`;
  // A reader's report is in the reader's words. Anything else is a note for operators.
  return disputeKind === "public_correction" ? description : null;
}

/* ── The page ───────────────────────────────────────────────────────── */

export interface LogWords {
  /** By dispute id. */
  disputes: Record<string, DisputeWords>;
  /** By group key: what the site shows now, or null when it shows nothing. */
  shown: Record<string, SideWords | null>;
}

export function logWords(groups: readonly DisputeFactGroup<PublicDisputeRow>[], facts: CanonicalFacts): LogWords {
  const outputOf = (group: DisputeFactGroup<PublicDisputeRow>) => facts[group.country.id]?.[group.factKey];
  return {
    shown: Object.fromEntries(groups.map((group) => [group.key, shownWords(group.factKey, outputOf(group))])),
    disputes: Object.fromEntries(
      groups.flatMap((group) =>
        group.members.map((dispute) => [
          dispute.id,
          {
            fact: factTitle(dispute.factKey),
            a: sideWords(dispute.factA, dispute.factKey, dispute.createdAt, outputOf(group)),
            b: sideWords(dispute.factB, dispute.factKey, dispute.createdAt, outputOf(group)),
            raised: raisedWords(dispute),
          },
        ]),
      ),
    ),
  };
}

/** "World Bank and CIA World Factbook", from the filter's "world_bank|cia_factbook". */
export function pairWords(value: string): string {
  const [a, b] = value.split("|");
  return a && b ? `${named(a).name} and ${named(b).name}` : a || b ? `${named(a || b).name} alone` : "Records no longer kept";
}
