import assert from "node:assert/strict";
import test from "node:test";

import { buildAdapterVersionsSnapshot } from "../../../../../scripts/generate-adapter-versions";
import {
  adapterVersionHashes,
  freezeCandidateObservation,
  replayCandidateRelease,
  resolverVersionHash,
} from "../candidate-vintage";
import type { FactRow } from "../types";

const vintageLabel = "Civica Atlas Reconciled v0.3-beta — vintage 2026-Q2";
const cutAt = "2026-07-15T04:00:00.000Z";

function row(id: string, sourceId: string, value: number, retrievedAt: string): FactRow {
  return {
    id, jurisdictionId: "11111111-1111-4111-8111-111111111111", factKey: "population_total",
    factGroup: "B", category: "demographics", sourceId, sourceUrl: `https://example.test/${sourceId}`,
    wikidataQid: null, wikidataPid: null, wikidataRank: null, references: null,
    factValue: String(value), factValueNumeric: value, factUnit: "people", factYear: 2025,
    valueJson: null, valueStatus: "observed", valueStatusReason: null, asOf: "2025-01-01",
    dataVintageYear: 2025, retrievedAt, upstreamVintageLabel: `${sourceId}-2025`,
    methodologyVersion: "v0.3-beta", status: "active", statusReason: null, sourceNote: null,
    valueType: "measured", growthMethodology: null,
  };
}

function frozen(candidate: FactRow, sourceHash: string | null = null) {
  return freezeCandidateObservation({ vintageLabel, cutAt, candidate, sourceHash, sourceSnapshotId: null, adapterVersionHash: "sha256:adapter" });
}

test("offline replay is deterministic across candidate ordering", () => {
  const candidates = [frozen(row("wb", "world_bank", 100, "2026-07-01T00:00:00.000Z"), "sha256:payload"), frozen(row("cia", "cia_factbook", 99, "2026-06-01T00:00:00.000Z"))];
  const a = replayCandidateRelease({ vintageLabel, cutAt, methodologyVersion: "v0.3-beta", resolverVersionHash: "sha256:resolver", candidates });
  const b = replayCandidateRelease({ vintageLabel, cutAt, methodologyVersion: "v0.3-beta", resolverVersionHash: "sha256:resolver", candidates: [...candidates].reverse() });
  assert.deepEqual(a.manifest, b.manifest);
  assert.equal(a.manifest.candidateCount, 2);
  assert.equal(a.manifest.winnerCount, 1);
});

test("replay fails when a frozen candidate is mutated", () => {
  const candidate = frozen(row("wb", "world_bank", 100, "2026-07-01T00:00:00.000Z"));
  candidate.candidate.factValueNumeric = 101;
  assert.throws(() => replayCandidateRelease({ vintageLabel, cutAt, methodologyVersion: "v0.3-beta", resolverVersionHash: "sha256:resolver", candidates: [candidate] }), /hash drift/);
});

test("replay rejects duplicate source candidates for a fact", () => {
  const one = frozen(row("wb-1", "world_bank", 100, "2026-07-01T00:00:00.000Z"));
  const two = frozen(row("wb-2", "world_bank", 101, "2026-07-02T00:00:00.000Z"));
  assert.throws(() => replayCandidateRelease({ vintageLabel, cutAt, methodologyVersion: "v0.3-beta", resolverVersionHash: "sha256:resolver", candidates: [one, two] }), /Duplicate candidate identity/);
});

test("rows without an upstream payload hash retain an exact normalized-observation hash", () => {
  const candidate = frozen(row("cia", "cia_factbook", 99, "2026-06-01T00:00:00.000Z"));
  assert.equal(candidate.inputEvidenceKind, "normalized_observation_hash");
  assert.equal(candidate.inputEvidenceHash, candidate.candidateContentHash);
});

test("replay applies NSO precedence when jurisdictionIso3ById is supplied", () => {
  const jid = "11111111-1111-4111-8111-111111111111";
  const wb = frozen(row("wb", "world_bank", 68_000_000, "2026-07-01T00:00:00.000Z"));
  const insee = frozen(row("insee", "insee_fr", 68_400_000, "2026-07-01T00:00:00.000Z"));
  const replay = replayCandidateRelease({
    vintageLabel,
    cutAt,
    methodologyVersion: "v0.3-beta",
    resolverVersionHash: "sha256:resolver",
    candidates: [wb, insee],
    jurisdictionIso3ById: new Map([[jid, "FRA"]]),
  });
  const key = `${jid}\0population_total`;
  assert.equal(replay.resolutions[key]?.canonical?.sourceId, "insee_fr");
  assert.equal(replay.resolutions[key]?.jurisdictionIso3, "FRA");
});

test("replay applies NSO precedence from embedded frozen jurisdictionIso3 without live lookup", () => {
  const jid = "11111111-1111-4111-8111-111111111111";
  const wb = freezeCandidateObservation({
    vintageLabel,
    cutAt,
    candidate: row("wb", "world_bank", 68_000_000, "2026-07-01T00:00:00.000Z"),
    sourceHash: null,
    sourceSnapshotId: null,
    adapterVersionHash: "sha256:adapter",
    jurisdictionIso3: "FRA",
  });
  const insee = freezeCandidateObservation({
    vintageLabel,
    cutAt,
    candidate: row("insee", "insee_fr", 68_400_000, "2026-07-01T00:00:00.000Z"),
    sourceHash: null,
    sourceSnapshotId: null,
    adapterVersionHash: "sha256:adapter",
    jurisdictionIso3: "FRA",
  });
  const replay = replayCandidateRelease({
    vintageLabel,
    cutAt,
    methodologyVersion: "v0.3-beta",
    resolverVersionHash: "sha256:resolver",
    candidates: [wb, insee],
  });
  const key = `${jid}\0population_total`;
  assert.equal(replay.resolutions[key]?.canonical?.sourceId, "insee_fr");
  assert.equal(replay.resolutions[key]?.jurisdictionIso3, "FRA");
});

test("resolverVersionHash and adapterVersionHashes serve precomputed 64-hex hashes without runtime source reads", () => {
  const liveSnapshot = buildAdapterVersionsSnapshot();
  const resolverHash = resolverVersionHash();
  assert.match(resolverHash, /^[a-f0-9]{64}$/);
  assert.equal(resolverHash, liveSnapshot.resolverVersionHash);

  const hashes = adapterVersionHashes(["world_bank", "cia_factbook"]);
  assert.match(hashes.get("world_bank") ?? "", /^[a-f0-9]{64}$/);
  assert.match(hashes.get("cia_factbook") ?? "", /^[a-f0-9]{64}$/);
  assert.equal(hashes.get("world_bank"), liveSnapshot.sourceAdapterHashes.world_bank);
  assert.equal(hashes.get("cia_factbook"), liveSnapshot.sourceAdapterHashes.cia_factbook);

  assert.throws(
    () => adapterVersionHashes(["nonexistent_source_xyz"]),
    /No registered production adapter for candidate source nonexistent_source_xyz/,
  );
});
