import { createHash } from "node:crypto";

import adapterVersions from "@/lib/data/adapter-versions.generated.json";
import { stableStringify } from "@/lib/data/frozen-vintage";
import { getFactKey } from "./fact-keys";
import { resolveFromRows } from "./resolver";
import type { FactRow, ResolverOutput } from "./types";

export const CANDIDATE_SNAPSHOT_SCHEMA_VERSION = "reconciliation-candidate-snapshot/v1";
export const CANDIDATE_RELEASE_SCHEMA_VERSION = "reconciliation-candidate-release/v1";

/** Exact resolver input plus the immutable evidence that identifies its source input. */
export interface FrozenCandidateObservation {
  schemaVersion: typeof CANDIDATE_SNAPSHOT_SCHEMA_VERSION;
  vintageLabel: string;
  cutAt: string;
  candidate: FactRow;
  sourceRowId: string;
  sourceHash: string | null;
  sourceSnapshotId: string | null;
  inputEvidenceKind: "source_payload_hash" | "normalized_observation_hash";
  inputEvidenceHash: string;
  adapterVersionHash: string;
  candidateContentHash: string;
  /** Optional cut-time ISO3 code retained for deterministic offline NSO tie-breaking. */
  jurisdictionIso3?: string | null;
}

export interface CandidateReleaseManifest {
  schemaVersion: typeof CANDIDATE_RELEASE_SCHEMA_VERSION;
  vintageLabel: string;
  cutAt: string;
  methodologyVersion: string;
  resolverVersionHash: string;
  candidateCount: number;
  winnerCount: number;
  candidateSetChecksum: string;
  winnerSetChecksum: string;
}

export interface CandidateReplayResult {
  manifest: CandidateReleaseManifest;
  resolutions: Record<string, ResolverOutput>;
}

export interface CandidateReleasePackage extends CandidateReplayResult {
  candidates: FrozenCandidateObservation[];
  inputManifest: {
    schemaVersion: "reconciliation-candidate-input-manifest/v1";
    sources: Array<{ sourceId: string; candidateCount: number; payloadHashes: number; normalizedObservationHashes: number; adapterVersionHash: string }>;
  };
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function resolverVersionHash(): string {
  return adapterVersions.resolverVersionHash;
}

export function adapterVersionHashes(sourceIds: readonly string[]): Map<string, string> {
  const sourceHashes: Record<string, string> = adapterVersions.sourceAdapterHashes;
  const output = new Map<string, string>();
  for (const sourceId of [...new Set(sourceIds)].sort()) {
    const hash = sourceHashes[sourceId];
    if (!hash) throw new Error(`No registered production adapter for candidate source ${sourceId}`);
    output.set(sourceId, hash);
  }
  return output;
}

/** Hashes every field consumed by the resolver; mutable source-row identity is only lineage. */
export function candidateContentHash(candidate: FactRow): string {
  return sha256(stableStringify(candidate));
}

export function freezeCandidateObservation(input: {
  vintageLabel: string;
  cutAt: string;
  candidate: FactRow;
  sourceHash: string | null;
  sourceSnapshotId: string | null;
  adapterVersionHash: string;
  jurisdictionIso3?: string | null;
}): FrozenCandidateObservation {
  const contentHash = candidateContentHash(input.candidate);
  const frozen: FrozenCandidateObservation = {
    schemaVersion: CANDIDATE_SNAPSHOT_SCHEMA_VERSION,
    vintageLabel: input.vintageLabel,
    cutAt: input.cutAt,
    candidate: structuredClone(input.candidate),
    sourceRowId: input.candidate.id,
    sourceHash: input.sourceHash,
    sourceSnapshotId: input.sourceSnapshotId,
    inputEvidenceKind: input.sourceHash ? "source_payload_hash" : "normalized_observation_hash",
    inputEvidenceHash: input.sourceHash ?? contentHash,
    adapterVersionHash: input.adapterVersionHash,
    candidateContentHash: contentHash,
  };
  if (input.jurisdictionIso3 !== undefined) {
    frozen.jurisdictionIso3 = input.jurisdictionIso3;
  }
  return frozen;
}

export function candidateSetChecksum(candidates: readonly FrozenCandidateObservation[]): string {
  return sha256(stableStringify([...candidates]
    .map((row) => ({
      jurisdictionId: row.candidate.jurisdictionId,
      factKey: row.candidate.factKey,
      sourceId: row.candidate.sourceId,
      sourceRowId: row.sourceRowId,
      candidateContentHash: row.candidateContentHash,
      inputEvidenceHash: row.inputEvidenceHash,
      adapterVersionHash: row.adapterVersionHash,
    }))
    .sort((a, b) => stableStringify(a).localeCompare(stableStringify(b)))));
}

function resolutionKey(jurisdictionId: string, factKey: string): string {
  return `${jurisdictionId}\0${factKey}`;
}

type Iso3Lookup = ReadonlyMap<string, string | null> | Readonly<Record<string, string | null>>;

function lookupJurisdictionIso3(
  lookup: Iso3Lookup | undefined,
  jurisdictionId: string,
): string | null {
  if (!lookup) return null;
  if (lookup instanceof Map || typeof (lookup as ReadonlyMap<string, string | null>).get === "function") {
    return (lookup as ReadonlyMap<string, string | null>).get(jurisdictionId) ?? null;
  }
  return (lookup as Readonly<Record<string, string | null>>)[jurisdictionId] ?? null;
}

export function replayCandidateRelease(input: {
  vintageLabel: string;
  cutAt: string;
  methodologyVersion: string;
  resolverVersionHash: string;
  candidates: readonly FrozenCandidateObservation[];
  jurisdictionIso3ById?: Iso3Lookup;
}): CandidateReplayResult {
  if (input.candidates.length === 0) throw new Error("Candidate release is empty");
  const groups = new Map<string, FactRow[]>();
  const identities = new Set<string>();
  const frozenByRowId = new Map<string, FrozenCandidateObservation>();
  const embeddedIso3ById = new Map<string, string | null>();
  for (const frozen of input.candidates) {
    if (frozen.vintageLabel !== input.vintageLabel || frozen.cutAt !== input.cutAt) throw new Error("Candidate release mixes vintage identity or cutoff");
    if (candidateContentHash(frozen.candidate) !== frozen.candidateContentHash) throw new Error(`Candidate content hash drift: ${frozen.sourceRowId}`);
    const identity = `${frozen.candidate.jurisdictionId}\0${frozen.candidate.factKey}\0${frozen.candidate.sourceId}`;
    if (identities.has(identity)) throw new Error(`Duplicate candidate identity: ${identity}`);
    identities.add(identity);
    if (frozen.jurisdictionIso3 !== undefined) {
      const prior = embeddedIso3ById.get(frozen.candidate.jurisdictionId);
      if (prior !== undefined && prior !== frozen.jurisdictionIso3) {
        throw new Error(`Conflicting frozen jurisdictionIso3 for ${frozen.candidate.jurisdictionId}`);
      }
      embeddedIso3ById.set(frozen.candidate.jurisdictionId, frozen.jurisdictionIso3);
    }
    frozenByRowId.set(frozen.sourceRowId, frozen);
    const key = resolutionKey(frozen.candidate.jurisdictionId, frozen.candidate.factKey);
    groups.set(key, [...(groups.get(key) ?? []), structuredClone(frozen.candidate)]);
  }

  const resolutions: Record<string, ResolverOutput> = {};
  const winners: Array<{ key: string; sourceRowId: string; candidateContentHash: string; decisionReason: string }> = [];
  for (const [key, rows] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const definition = getFactKey(rows[0].factKey);
    if (!definition) throw new Error(`Unknown frozen fact key: ${rows[0].factKey}`);
    const jurisdictionIso3 =
      lookupJurisdictionIso3(input.jurisdictionIso3ById, rows[0].jurisdictionId) ??
      embeddedIso3ById.get(rows[0].jurisdictionId) ??
      null;
    const core = resolveFromRows(rows, definition, jurisdictionIso3);
    const resolution: ResolverOutput = {
      jurisdictionId: rows[0].jurisdictionId,
      jurisdictionIso3,
      factKey: rows[0].factKey,
      isDisputed: false,
      ...core,
    };
    resolutions[key] = resolution;
    if (resolution.canonical) {
      const frozen = frozenByRowId.get(resolution.canonical.id);
      if (!frozen) throw new Error(`Winner is absent from frozen candidates: ${resolution.canonical.id}`);
      winners.push({ key, sourceRowId: resolution.canonical.id, candidateContentHash: frozen.candidateContentHash, decisionReason: resolution.decisionReason });
    }
  }
  const winnerSetChecksum = sha256(stableStringify(winners));
  return {
    resolutions,
    manifest: {
      schemaVersion: CANDIDATE_RELEASE_SCHEMA_VERSION,
      vintageLabel: input.vintageLabel,
      cutAt: input.cutAt,
      methodologyVersion: input.methodologyVersion,
      resolverVersionHash: input.resolverVersionHash,
      candidateCount: input.candidates.length,
      winnerCount: winners.length,
      candidateSetChecksum: candidateSetChecksum(input.candidates),
      winnerSetChecksum,
    },
  };
}

export function buildCandidateReleasePackage(input: {
  vintageLabel: string;
  cutAt: string;
  methodologyVersion: string;
  rows: ReadonlyArray<{ candidate: FactRow; sourceHash: string | null; sourceSnapshotId: string | null }>;
  adapterHashes?: ReadonlyMap<string, string>;
  resolverHash?: string;
  jurisdictionIso3ById?: Iso3Lookup;
}): CandidateReleasePackage {
  const cut = Date.parse(input.cutAt);
  if (!Number.isFinite(cut)) throw new Error("Candidate release cutoff is invalid");
  if (!input.rows.length) throw new Error("Candidate release is empty");
  for (const row of input.rows) {
    if (Date.parse(row.candidate.retrievedAt) > cut) throw new Error(`Post-cut candidate cannot enter release: ${row.candidate.id}`);
  }
  const hashes = input.adapterHashes ?? adapterVersionHashes(input.rows.map((row) => row.candidate.sourceId));
  const candidates = input.rows.map((row) => {
    const adapterVersionHash = hashes.get(row.candidate.sourceId);
    if (!adapterVersionHash) throw new Error(`Missing adapter version for ${row.candidate.sourceId}`);
    return freezeCandidateObservation({
      vintageLabel: input.vintageLabel,
      cutAt: input.cutAt,
      candidate: row.candidate,
      sourceHash: row.sourceHash,
      sourceSnapshotId: row.sourceSnapshotId,
      adapterVersionHash,
      ...(input.jurisdictionIso3ById
        ? {
            jurisdictionIso3: lookupJurisdictionIso3(
              input.jurisdictionIso3ById,
              row.candidate.jurisdictionId,
            ),
          }
        : {}),
    });
  });
  const replay = replayCandidateRelease({
    vintageLabel: input.vintageLabel,
    cutAt: input.cutAt,
    methodologyVersion: input.methodologyVersion,
    resolverVersionHash: input.resolverHash ?? resolverVersionHash(),
    candidates,
    jurisdictionIso3ById: input.jurisdictionIso3ById,
  });
  const sources = [...new Set(candidates.map((row) => row.candidate.sourceId))].sort().map((sourceId) => {
    const rows = candidates.filter((row) => row.candidate.sourceId === sourceId);
    return {
      sourceId,
      candidateCount: rows.length,
      payloadHashes: rows.filter((row) => row.inputEvidenceKind === "source_payload_hash").length,
      normalizedObservationHashes: rows.filter((row) => row.inputEvidenceKind === "normalized_observation_hash").length,
      adapterVersionHash: hashes.get(sourceId)!,
    };
  });
  return { ...replay, candidates, inputManifest: { schemaVersion: "reconciliation-candidate-input-manifest/v1", sources } };
}
