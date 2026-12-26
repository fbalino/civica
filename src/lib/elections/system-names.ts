/**
 * IPU Parline describes how a chamber is elected twice: by a family ("mixed
 * system") and by a kind within it ("parallel systems"). For a few chambers
 * the kind it gives belongs to another family. Then the wider claim stands
 * alone, on every page: the family is what other sources say too, and the kind
 * would name a rule the family rules out.
 */

/** The kinds as a label names them. IPU's own terms are the source of truth; these are display strings only. */
export const IPU_SUBTYPE_LABEL: Record<string, string> = {
  first_past_the_post_fptp: "First Past the Post",
  first_past_the_post_fptp__block_vote_bv: "FPTP + Block Vote",
  list_proportional_representation_list_pr: "List PR",
  two_round_system_trs: "Two-Round",
  parallel_systems: "Parallel (MMM)",
  mixed_member_proportional_system_mmp: "Mixed-Member Proportional",
  single_non_transferable_vote_sntv: "Single Non-Transferable Vote",
  block_vote_bv: "Block Vote",
  single_transferable_vote_stv: "Single Transferable Vote",
  alternative_vote_av: "Alternative Vote",
  other: "Other",
};

/** The families, for a chamber whose kind is not given or not to be believed. */
export const IPU_FAMILY_LABEL: Record<string, string> = {
  plurality_majority: "Plurality / Majority",
  proportional_representation: "Proportional Representation",
  mixed_system: "Mixed",
  other_systems: "Other",
};

/** "Mixed" alone names nothing beside the name of a chamber. */
const MIXED = "Mixed system";

/** The family IPU files each kind under. */
const FAMILY_OF: Readonly<Record<string, string>> = {
  first_past_the_post_fptp: "plurality_majority",
  first_past_the_post_fptp__block_vote_bv: "plurality_majority",
  two_round_system_trs: "plurality_majority",
  block_vote_bv: "plurality_majority",
  alternative_vote_av: "plurality_majority",
  list_proportional_representation_list_pr: "proportional_representation",
  single_transferable_vote_stv: "proportional_representation",
  parallel_systems: "mixed_system",
  mixed_member_proportional_system_mmp: "mixed_system",
  single_non_transferable_vote_sntv: "other_systems",
  other: "other_systems",
};

/** How a chamber is elected, as stored: IPU's two terms. */
export interface StoredSystem {
  family: string | null;
  subsystem: string | null;
}

/** The kind, or null where it belongs to another family than the one given. */
export const believedKind = ({ family, subsystem }: StoredSystem): string | null =>
  subsystem !== null && family !== null && (FAMILY_OF[subsystem] ?? family) !== family ? null : subsystem;

/** "List PR", or the family's name alone where the kind does not fit it: "Mixed system". */
export function systemLabel(system: StoredSystem): string | null {
  const kind = believedKind(system);
  return (kind && IPU_SUBTYPE_LABEL[kind]) || (system.family === "mixed_system" ? MIXED : system.family && IPU_FAMILY_LABEL[system.family]) || null;
}

/**
 * The label stored with a vote. It was copied from the kind recorded for the
 * chamber, so it falls with it. A vote held under another rule keeps its own.
 */
export const systemOfVote = (label: string | null, chamber: StoredSystem | undefined): string | null =>
  label !== null && chamber && chamber.subsystem !== null && IPU_SUBTYPE_LABEL[chamber.subsystem] === label ? systemLabel(chamber) : label;

/** The CIA World Factbook's names for the same families. */
const FACTBOOK_FAMILY: Readonly<Record<string, string>> = {
  "plurality/majority": "plurality_majority",
  "proportional representation": "proportional_representation",
  "mixed system": "mixed_system",
  "other systems": "other_systems",
};

const familyOfLabel = (label: string): string | null =>
  Object.entries(FAMILY_OF).find(([kind]) => IPU_SUBTYPE_LABEL[kind] === label)?.[1] ?? Object.entries(IPU_FAMILY_LABEL).find(([family, name]) => name === label || (family === "mixed_system" && label === MIXED))?.[0] ?? null;

/**
 * The system the Factbook gives for a vote, where it is of another family than
 * the label on record. IPU Parline describes the rule in force now, which can
 * be newer than the vote: Kazakhstan changed its own in 2026.
 */
export function otherSystemAtVote(label: string | null, factbook: string | null | undefined): string | null {
  const [own, other] = [label && familyOfLabel(label), factbook && FACTBOOK_FAMILY[factbook.toLowerCase()]];
  return own && other && own !== other ? factbook!.toLowerCase() : null;
}

/** The labels as they read after "elected by". */
const IN_WORDS: Readonly<Record<string, string>> = {
  "List PR": "party-list proportional representation",
  "First Past the Post": "first past the post",
  "Mixed-Member Proportional": "mixed-member proportional representation",
  "Parallel (MMM)": "parallel voting",
  "Two-Round": "voting in two rounds",
  "FPTP + Block Vote": "first past the post and block vote",
  "Plurality / Majority": "plurality or majority",
  Mixed: "a mixed system",
  [MIXED]: "a mixed system",
  Other: "rules that IPU Parline files under no common name",
};
export const systemInWords = (label: string): string => IN_WORDS[label] ?? label.toLowerCase();
