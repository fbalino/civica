/**
 * The disputes log's codes in words. Browser code imports this module, so it
 * holds no database or registry import. A code nobody mapped is never printed:
 * it gets a sentence that says so.
 */
import { possessive } from "@/lib/factbook/reconcile/reader-language";
import type { DisputeFactGroup, PublicDisputeRow } from "@/lib/db/queries-data-disputes";
import { capital } from "@/lib/text/case";
import type { SideWords } from "./word-types";

export const KINDS: Readonly<Record<string, string>> = {
  material_error: "Too far apart",
  plausibility_envelope: "Outside the possible range",
  group_a_override: "A fixed fact differs",
  group_c_override: "A description differs",
  rank_demoted: "Wikidata withdrew its claim",
  public_correction: "Reported by a reader",
  other: "Other",
};

export const FACT_GROUPS: Readonly<Record<string, string>> = {
  A: "Group A, fixed facts",
  B: "Group B, changing figures",
  C: "Group C, descriptions",
};

type Sides = { a: Pick<SideWords, "said">; b: Pick<SideWords, "said"> };

const kept = (winner: Pick<SideWords, "said">, loser: Pick<SideWords, "said">) =>
  `A reviewer kept ${possessive(winner.said)} figure and set aside ${possessive(loser.said)}.`;

/** How a dispute ended, by its stored status. */
export const OUTCOMES: Readonly<Record<string, (sides: Sides) => string>> = {
  resolved_a_wins: ({ a, b }) => kept(a, b),
  resolved_b_wins: ({ a, b }) => kept(b, a),
  resolved_held: () => "A reviewer looked at it and changed nothing. Civica’s rules go on choosing between the two.",
  resolved_auto_stale: () => "Closed automatically. With its current rules and records the resolver no longer raises it.",
  rejected_invalid: () => "A reviewer rejected it as invalid.",
};

export const outcomeWords = (status: string, sides: Sides): string => OUTCOMES[status]?.(sides) ?? "Closed. How it ended is not recorded in a form this page can read.";

/* ── Audit history ──────────────────────────────────────────────────── */

const ACTIONS: Readonly<Record<string, string>> = {
  reviewer_decision: "Reviewer’s decision",
  auto_resolve_stale: "Closed automatically",
  reopen: "Reopened",
  resolver_recompute: "Worked out again",
  methodology_version_bump: "New version of the method",
  sync_rejected: "Record turned away",
  sync_admitted: "Record let in",
};
export const actionWords = (action: string): string => ACTIONS[action] ?? "Another action";

const STATES: Readonly<Record<string, (sides: Sides) => string>> = {
  open: () => "open",
  in_review: () => "under review",
  resolved_a_wins: ({ a }) => `${possessive(a.said)} figure kept`,
  resolved_b_wins: ({ b }) => `${possessive(b.said)} figure kept`,
  resolved_held: () => "closed without a change",
  resolved_auto_stale: () => "closed automatically",
  rejected_invalid: () => "rejected as invalid",
};
const stateWords = (status: string, sides: Sides) => STATES[status]?.(sides) ?? "another state";

export const changeWords = (before: string | null, after: string | null, sides: Sides): string =>
  before && after ? capital(`${stateWords(before, sides)}, then ${stateWords(after, sides)}`) : "No change of state";

const AUTOMATIC_NOTE = "resolver no longer emits this dispute under current methodology";
/** The automatic check always leaves the same note, written for operators. A person's note stays as written. */
export const noteWords = (note: string | null): string => (note === null || note === "" ? "None" : note === AUTOMATIC_NOTE ? "The resolver no longer raises it." : note);

/* ── The closed row ─────────────────────────────────────────────────── */

/**
 * The pair a closed row speaks for. An open pair comes first, because the fact
 * is still in dispute; then one a person settled, with a note before without;
 * and only then one that closed by itself. Within each the widest gap stays first.
 */
export function pairToShow(members: DisputeFactGroup<PublicDisputeRow>["members"]): PublicDisputeRow {
  const order = ({ statusBucket, reviewerNotes }: PublicDisputeRow) =>
    statusBucket === "open" ? 0 : statusBucket === "resolved" ? (reviewerNotes ? 1 : 2) : 3;
  return members.reduce((first, member) => (order(member) < order(first) ? member : first));
}
