import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import {
  DARK_ENGRAVING_CAPTIONS,
  ENGRAVING_CAPTIONS,
} from "../src/lib/data/engraving-captions";
import {
  DARK_TERRITORY_ENGRAVING_CAPTIONS,
  TERRITORY_ENGRAVING_CAPTIONS,
} from "../src/lib/data/territory-engraving-captions";
import {
  EDITORIAL_ILLUSTRATION_RIGHTS_EFFECTIVE_ON,
  EDITORIAL_ILLUSTRATION_RIGHTS_POLICY,
  EDITORIAL_ILLUSTRATION_RIGHTS_VERSION,
} from "../src/lib/illustrations/rights-policy";

const root = process.cwd();
const assetRoot = path.join(root, "public/engravings");
const outputFile = path.join(root, "src/lib/illustrations/illustration-manifest.generated.json");
const forwardRecordFile = path.join(
  root,
  "data/illustration-generation-records.v1.json",
);

const PAGE_SUBJECTS: Record<string, { subject: string; routes: string[] }> = {
  about: { subject: "Classical civic architecture and archival research motifs", routes: ["/about"] },
  atlas: { subject: "World atlas and comparative reference motifs", routes: ["/atlas"] },
  compare: { subject: "Paired columns and comparative-research motifs", routes: ["/compare"] },
  countries: { subject: "World landmarks and country-reference motifs", routes: ["/country"] },
  index: { subject: "Measurement, scales, and governance-research motifs", routes: ["/civica-index", "/design-system"] },
  methodology: { subject: "Books, instruments, and research-method motifs", routes: ["/methodology"] },
  record: { subject: "Editorial archive and written-record motifs", routes: ["/blog"] },
};

const SHARED_SUBJECTS: Record<string, { subject: string; routes: string[] }> = {
  hero: { subject: "Classical civic landscape and atlas motifs", routes: ["/", "/constitution", "/rankings", "/elections", "/governance-evidence", "/compare", "global-mobile-navigation"] },
  "footer-trust": { subject: "Institutional architecture used as a footer trust-band texture", routes: ["global-footer"] },
  "trusted-source-logos": { subject: "Raster strip naming trusted data publishers", routes: ["global-footer"] },
  "spot-column": { subject: "Classical column editorial motif", routes: ["/", "explore-navigation"] },
  "spot-compass": { subject: "Compass editorial motif", routes: ["/not-found", "explore-navigation"] },
  "spot-globe": { subject: "Globe editorial motif", routes: ["/", "explore-navigation"] },
  "home-governance-evidence": {
    subject: "Archival source folios and research instruments used as a Governance Evidence editorial motif",
    routes: ["/"],
  },
  "explore-countries": {
    subject: "Open civic atlas index, compass divider, and laurel editorial motif",
    routes: ["/country", "explore-navigation"],
  },
  "explore-world-atlas": {
    subject: "Terrestrial globe and meridian-stand editorial motif",
    routes: ["/atlas", "explore-navigation"],
  },
  "explore-compare": {
    subject: "Paired institutional specimen cards and surveyor's divider editorial motif",
    routes: ["/compare", "explore-navigation"],
  },
  "explore-constitutions": {
    subject: "Bound civic charter, classical column, and unmarked seal editorial motif",
    routes: ["/constitution", "explore-navigation"],
  },
  "explore-parties": {
    subject: "Semicircular assembly and neutral coalition-table editorial motif",
    routes: ["/parties", "explore-navigation"],
  },
  "explore-elections": {
    subject: "Civic ballot box, unmarked ballot, and abstract tally-sheet editorial motif",
    routes: ["/elections", "explore-navigation"],
  },
  "explore-rankings": {
    subject: "Surveyor's balance and neutral ordered-marker editorial motif",
    routes: ["/rankings", "explore-navigation"],
  },
  "explore-organizations": {
    subject: "Interlocking geographic rings and neutral globe-grid editorial motif",
    routes: ["/organizations", "explore-navigation"],
  },
  "spot-laurel": { subject: "Laurel editorial motif", routes: ["explore-navigation"] },
  "spot-mountains": { subject: "Mountain landscape editorial motif", routes: ["explore-navigation"] },
  "spot-ship": { subject: "Historical ship editorial motif", routes: ["explore-navigation"] },
};

export type GitIntroduction = { commit: string; committedAt: string };

type CheckedManifestAsset = {
  path: string;
  file?: {
    sha256?: unknown;
  };
  origin?: {
    firstTrackedCommit?: unknown;
    firstTrackedAt?: unknown;
  };
};

type ForwardAssetRecord = {
  theme: "light" | "dark";
  path: string;
  sha256: string;
  width: number;
  height: number;
  format: string;
  sourceOutputSha256: string;
};

type ForwardGenerationRecord = {
  id: string;
  assetKey: string;
  route: string;
  subject: string;
  caption: string;
  assets: ForwardAssetRecord[];
  generation: {
    provider: string;
    tool: string;
    model: string;
    version: string;
    modelDisclosure: string;
    accountContext: string;
    accountTerms: {
      name: string;
      url: string;
      effectiveOn: string;
      checkedOn: string;
      applicabilityBasis: string;
      outputRightsSummary: string;
      nonUniquenessSummary: string;
    };
    seed: number | string | null;
    seedDisclosure: string;
    parameters: Record<string, string | number | boolean | null>;
  };
  prompts: {
    light: string;
    dark: string;
    negativePrompt: string;
  };
  references: Array<Record<string, unknown>>;
  referenceDisclosure: string;
  humanDirection: Record<string, unknown>;
  selection: Record<string, unknown>;
  transformations: Array<Record<string, unknown>>;
  screenings: Array<{
    id: string;
    disposition: string;
    reason: string;
  }>;
  review: Record<string, unknown> & {
    reviewer: string;
    reviewedOn: string;
    outcome: string;
  };
  release: Record<string, unknown> & {
    releaseIdentity: string;
    status: string;
  };
  correctionHistory: Array<Record<string, unknown>>;
};

async function loadForwardRecords() {
  const parsed = JSON.parse(await readFile(forwardRecordFile, "utf8")) as {
    contract?: string;
    records?: ForwardGenerationRecord[];
  };
  if (parsed.contract !== "civica-editorial-illustration-forward-records/v1") {
    throw new Error("forward illustration record contract drifted");
  }
  const byPath = new Map<
    string,
    { record: ForwardGenerationRecord; asset: ForwardAssetRecord }
  >();
  for (const record of parsed.records ?? []) {
    for (const asset of record.assets) {
      if (byPath.has(asset.path)) {
        throw new Error(`duplicate forward illustration record: ${asset.path}`);
      }
      byPath.set(asset.path, { record, asset });
    }
  }
  return byPath;
}

function gitIntroductions() {
  const revisions = ["HEAD"];
  try {
    const mergeHead = execFileSync(
      "git",
      ["rev-parse", "--verify", "MERGE_HEAD"],
      {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    ).trim();
    if (mergeHead) revisions.push(mergeHead);
  } catch {
    // Outside an in-progress merge, HEAD is the complete checked history.
  }
  const output = execFileSync(
    "git",
    [
      "log",
      "--reverse",
      "--diff-filter=A",
      "--format=COMMIT%x09%H%x09%aI",
      "--name-only",
      ...revisions,
      "--",
      "public/engravings",
    ],
    { cwd: root, encoding: "utf8" },
  );
  const introductions = new Map<string, GitIntroduction>();
  let current: GitIntroduction | null = null;
  for (const line of output.split("\n")) {
    if (line.startsWith("COMMIT\t")) {
      const [, commit, committedAt] = line.split("\t");
      current = { commit, committedAt };
    } else if (current && line.startsWith("public/engravings/") && !introductions.has(line)) {
      introductions.set(line, current);
    }
  }
  return introductions;
}

function isShallowRepository() {
  return (
    execFileSync("git", ["rev-parse", "--is-shallow-repository"], {
      cwd: root,
      encoding: "utf8",
    }).trim() === "true"
  );
}

async function loadCheckedManifestAssets() {
  let parsed: { contract?: unknown; assets?: unknown };
  try {
    parsed = JSON.parse(await readFile(outputFile, "utf8")) as {
      contract?: unknown;
      assets?: unknown;
    };
  } catch (error) {
    throw new Error(
      `shallow repository requires a readable checked illustration manifest: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
  if (
    parsed.contract !== "civica-editorial-illustration-manifest/v1" ||
    !Array.isArray(parsed.assets)
  ) {
    throw new Error(
      "shallow repository requires a valid checked illustration manifest",
    );
  }
  const byPath = new Map<string, CheckedManifestAsset>();
  for (const candidate of parsed.assets) {
    if (
      !candidate ||
      typeof candidate !== "object" ||
      typeof (candidate as CheckedManifestAsset).path !== "string"
    ) {
      throw new Error("checked illustration manifest contains an invalid asset");
    }
    const asset = candidate as CheckedManifestAsset;
    if (byPath.has(asset.path)) {
      throw new Error(
        `checked illustration manifest contains duplicate asset path: ${asset.path}`,
      );
    }
    byPath.set(asset.path, asset);
  }
  return byPath;
}

export function resolveGitIntroduction({
  relative,
  sha256,
  gitIntroduction,
  shallow,
  checkedAsset,
}: {
  relative: string;
  sha256: string;
  gitIntroduction?: GitIntroduction;
  shallow: boolean;
  checkedAsset?: CheckedManifestAsset;
}): GitIntroduction | undefined {
  if (!shallow) return gitIntroduction;
  if (!checkedAsset) {
    // A shallow boundary can make every file look newly introduced. Do not use
    // that synthetic history to exempt an asset from a forward record.
    return undefined;
  }
  if (checkedAsset.file?.sha256 !== sha256) {
    throw new Error(
      `${relative}: shallow clone cannot verify checked illustration provenance because the asset hash drifted`,
    );
  }
  const commit = checkedAsset.origin?.firstTrackedCommit;
  const committedAt = checkedAsset.origin?.firstTrackedAt;
  if (commit === null && committedAt === null) return undefined;
  if (
    typeof commit !== "string" ||
    !/^[0-9a-f]{40}$/.test(commit) ||
    typeof committedAt !== "string" ||
    Number.isNaN(Date.parse(committedAt))
  ) {
    throw new Error(
      `${relative}: checked illustration manifest has incomplete Git introduction provenance`,
    );
  }
  return { commit, committedAt };
}

async function assetFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await assetFiles(full)));
    else if (entry.name.endsWith(".webp")) files.push(full);
  }
  return files.sort();
}

export function identity(relative: string) {
  const directory = path.posix.dirname(relative);
  const filename = path.posix.basename(relative, ".webp");
  const dark = filename.endsWith("-dark");
  const key = dark ? filename.slice(0, -5) : filename;
  const category = directory.endsWith("/countries")
    ? "country"
    : directory.endsWith("/territories")
      ? "territory"
      : directory.endsWith("/pages")
        ? "page"
        : "shared";
  return { category, key, theme: dark ? "dark" : "light", filename } as const;
}

export function manifestKeyForAsset(relative: string, key: string) {
  return /^public\/engravings\/navigation\/spot-[^/]+(?:-dark)?\.webp$/.test(
    relative,
  )
    ? `navigation/${key}`
    : key;
}

export function illustrationManifestAssetId(
  category: string,
  manifestKey: string,
  theme: "light" | "dark",
) {
  return `${category}:${manifestKey}:${theme}`;
}

export function assertUniqueIllustrationManifestIds(
  assets: Array<{ id: string; path: string }>,
) {
  const pathsById = new Map<string, string>();
  for (const asset of assets) {
    const firstPath = pathsById.get(asset.id);
    if (firstPath) {
      throw new Error(
        `duplicate illustration manifest asset id ${asset.id}: ${firstPath}, ${asset.path}`,
      );
    }
    pathsById.set(asset.id, asset.path);
  }
}

function descriptiveFields(category: string, key: string, theme: "light" | "dark") {
  if (category === "country") {
    return {
      entity: { type: "country", idScheme: "iso3-lowercase", id: key },
      // Country pages show no picture; the file is published and no page shows it.
      routes: [] as string[],
      subject: theme === "dark" ? DARK_ENGRAVING_CAPTIONS[key] ?? ENGRAVING_CAPTIONS[key] : ENGRAVING_CAPTIONS[key],
    };
  }
  if (category === "territory") {
    return {
      entity: { type: "territory-or-special-jurisdiction", idScheme: "country-route-slug", id: key },
      routes: [] as string[],
      subject: theme === "dark" ? DARK_TERRITORY_ENGRAVING_CAPTIONS[key] ?? TERRITORY_ENGRAVING_CAPTIONS[key] : TERRITORY_ENGRAVING_CAPTIONS[key],
    };
  }
  const mapping = category === "page" ? PAGE_SUBJECTS[key] : SHARED_SUBJECTS[key];
  return {
    entity: { type: category === "page" ? "page" : "shared-component", idScheme: "civica-illustration-key", id: key },
    routes: mapping?.routes ?? ["unmapped-shared-surface"],
    subject: mapping?.subject ?? `Editorial motif: ${key}`,
  };
}

async function buildManifest() {
  const shallow = isShallowRepository();
  const introductions = shallow
    ? new Map<string, GitIntroduction>()
    : gitIntroductions();
  const checkedAssets = shallow
    ? await loadCheckedManifestAssets()
    : new Map<string, CheckedManifestAsset>();
  const forwardRecords = await loadForwardRecords();
  const consumedForwardRecords = new Set<string>();
  const files = await assetFiles(assetRoot);
  const fileSet = new Set(files.map((file) => path.relative(root, file).split(path.sep).join("/")));
  const assets = [];
  for (const file of files) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    const { category, key, theme } = identity(relative);
    const manifestKey = manifestKeyForAsset(relative, key);
    const pairRelative = relative.replace(theme === "dark" ? /-dark\.webp$/ : /\.webp$/, theme === "dark" ? ".webp" : "-dark.webp");
    const bytes = await readFile(file);
    const metadata = await sharp(bytes).metadata();
    const description = descriptiveFields(category, key, theme);
    const forward = forwardRecords.get(relative);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const introduction = resolveGitIntroduction({
      relative,
      sha256,
      gitIntroduction: introductions.get(relative),
      shallow,
      checkedAsset: checkedAssets.get(relative),
    });
    if (!introduction && !forward) {
      throw new Error(
        `${relative}: new illustration is missing a forward generation record`,
      );
    }
    if (forward) {
      consumedForwardRecords.add(relative);
      if (forward.record.assetKey !== key) {
        throw new Error(`${relative}: forward asset key does not match filename`);
      }
      if (forward.asset.theme !== theme) {
        throw new Error(`${relative}: forward theme does not match filename`);
      }
      if (forward.asset.sha256 !== sha256) {
        throw new Error(`${relative}: forward record hash drifted`);
      }
      if (
        forward.asset.width !== metadata.width ||
        forward.asset.height !== metadata.height ||
        forward.asset.format !== metadata.format
      ) {
        throw new Error(`${relative}: forward record file metadata drifted`);
      }
    }
    const countryGrade = category === "country" && theme === "dark" && key !== "gbr";
    const deterministicLogoStrip = relative.includes("trusted-source-logos");
    assets.push({
      id: illustrationManifestAssetId(category, manifestKey, theme),
      path: relative,
      publicUrl: `/${relative.replace(/^public\//, "")}`,
      category,
      theme,
      pairId: fileSet.has(pairRelative)
        ? illustrationManifestAssetId(
            category,
            manifestKey,
            theme === "dark" ? "light" : "dark",
          )
        : null,
      ...description,
      caption: description.subject ?? null,
      file: {
        sha256,
        bytes: bytes.length,
        format: metadata.format ?? null,
        width: metadata.width ?? null,
        height: metadata.height ?? null,
        aspectRatio: metadata.width && metadata.height ? Number((metadata.width / metadata.height).toFixed(6)) : null,
        colorSpace: metadata.space ?? null,
      },
      origin: {
        classification: deterministicLogoStrip ? "deterministic-raster-composition" : "ai-assisted-editorial-illustration",
        provider: forward?.record.generation.provider ?? null,
        model: forward
          ? forward.record.generation.model
          : deterministicLogoStrip
            ? "not-applicable"
            : "unknown-not-retained",
        version: forward?.record.generation.version ?? null,
        tool: forward
          ? forward.record.generation.tool
          : "unknown-not-retained",
        prompt: forward
          ? forward.record.prompts[theme]
          : deterministicLogoStrip
            ? "not-applicable"
            : "unknown-not-retained",
        negativePrompt: forward?.record.prompts.negativePrompt ?? null,
        sourceReferences: forward
          ? forward.record.references.length
            ? forward.record.references
            : forward.record.referenceDisclosure
          : "unknown-not-retained",
        parameters: forward?.record.generation.parameters ?? null,
        seed: forward?.record.generation.seed ?? null,
        accountContext: forward?.record.generation.accountContext ?? null,
        accountTerms: forward?.record.generation.accountTerms ?? null,
        humanDirection: forward?.record.humanDirection ?? null,
        selection: forward?.record.selection ?? null,
        provenanceStatus: forward
          ? "complete-forward-generation-record"
          : deterministicLogoStrip
            ? "partial-composition-session-not-retained"
            : "partial-irrecoverable-generation-session",
        firstTrackedCommit: introduction?.commit ?? null,
        firstTrackedAt: introduction?.committedAt ?? null,
      },
      editHistory: forward
        ? forward.record.transformations
        : countryGrade
          ? [{ method: "civica-engraving-color/v1-strength-60", date: "2026-07-12", evidence: "plan/evidence/EXP-006/corpus-batch-s60-report.json" }]
          : [],
      rights: {
        disclosure: "AI-assisted illustration; illustrative and non-documentary",
        policy: "/licensing#imagery",
        sourceEvidence: false,
        forwardRecord: forward
          ? path.relative(root, forwardRecordFile).split(path.sep).join("/")
          : null,
        screenings: forward?.record.screenings ?? null,
        review: forward?.record.review ?? null,
        release: forward?.record.release ?? null,
        correctionHistory: forward?.record.correctionHistory ?? null,
      },
      qa: {
        fileIntegrity: metadata.format === "webp" && Boolean(metadata.width && metadata.height) ? "pass" : "fail",
        captionCoverage: description.subject ? "pass" : "fail",
        colorContract: countryGrade ? "strength-60-batch-pass" : category === "country" && theme === "dark" && key === "gbr" ? "known-family-outlier" : "not-applicable-or-not-yet-audited",
        semanticLandmarkReview: ["fra", "gbr"].includes(key) && category === "country" ? "known-review-required" : "not-systematically-reverified",
      },
    });
  }
  assertUniqueIllustrationManifestIds(assets);
  for (const relative of forwardRecords.keys()) {
    if (!consumedForwardRecords.has(relative)) {
      throw new Error(
        `${relative}: forward illustration record has no matching asset`,
      );
    }
  }
  return {
    contract: "civica-editorial-illustration-manifest/v1",
    releaseDate: "2026-07-12",
    scope: "Every tracked WebP below public/engravings; README and non-WebP source files are excluded.",
    rightsPolicy: {
      version: EDITORIAL_ILLUSTRATION_RIGHTS_VERSION,
      effectiveOn: EDITORIAL_ILLUSTRATION_RIGHTS_EFFECTIVE_ON,
      operatorPolicy: "data/EDITORIAL-ILLUSTRATION-RIGHTS.md",
      publicDisclosure: "/licensing#imagery",
      thirdPartyReuse: EDITORIAL_ILLUSTRATION_RIGHTS_POLICY.thirdPartyReuse,
    },
    retention: {
      history: "git-and-frozen-release-snapshots",
      replacement: "superseding-record-or-tombstone",
      publicSecretsOrUnlicensedReferenceBytes: "prohibited",
    },
    limitations: [
      "Original generation sessions did not retain model, tool, prompt, seed, or source-reference metadata; those fields remain unknown rather than inferred.",
      "A caption identifies intended subject matter but is not evidence that every depicted landmark detail has been independently verified.",
      "Git introduction records first repository capture, not the image-generation time.",
    ],
    summary: {
      assetCount: assets.length,
      countryAssets: assets.filter((asset) => asset.category === "country").length,
      territoryAssets: assets.filter((asset) => asset.category === "territory").length,
      pageAssets: assets.filter((asset) => asset.category === "page").length,
      sharedAssets: assets.filter((asset) => asset.category === "shared").length,
      missingPairs: assets.filter((asset) => asset.pairId === null).length,
      missingCaptions: assets.filter((asset) => !asset.caption).length,
      irrecoverableGenerationSessions: assets.filter((asset) => asset.origin.provenanceStatus === "partial-irrecoverable-generation-session").length,
      completeForwardGenerationRecords: assets.filter(
        (asset) =>
          asset.origin.provenanceStatus === "complete-forward-generation-record",
      ).length,
    },
    assets,
  };
}

async function main() {
  const manifest = await buildManifest();
  const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
  if (process.argv.includes("--write")) {
    await writeFile(outputFile, serialized, "utf8");
    console.log(`Wrote ${path.relative(root, outputFile)} with ${manifest.summary.assetCount} assets.`);
    return;
  }
  const current = await readFile(outputFile, "utf8");
  if (current !== serialized) throw new Error("illustration manifest drifted; run npm run generate:illustration-manifest");
  if (manifest.summary.missingPairs || manifest.summary.missingCaptions) throw new Error(`manifest incomplete: ${manifest.summary.missingPairs} missing pairs, ${manifest.summary.missingCaptions} missing captions`);
  console.log(`Illustration manifest valid: ${manifest.summary.assetCount} assets, complete pairs and captions.`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
