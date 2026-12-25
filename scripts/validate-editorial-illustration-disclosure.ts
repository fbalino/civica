/**
 * CLM-014 editorial-illustration disclosure validator. Deterministic,
 * DB-free, network-free.
 *
 *   Run with: npm run validate:editorial-illustrations
 *
 * Checks three surfaces against the rules in
 * src/lib/illustrations/editorial-illustration-disclosure.ts:
 *
 *   1. `/licensing#imagery` — the canonical policy section must disclose
 *      non-documentary nature, tools, honest (incomplete) records posture,
 *      human/automated QA posture, a correction path, and conservative
 *      reuse rights — and must not contain documentary-photography
 *      language, a permissive reuse grant, or a false complete-manifest /
 *      complete-QA claim.
 *   2. The About page's imagery pointer — must link to /licensing#imagery,
 *      name the illustrations as AI-assisted, and stay a short pointer
 *      rather than duplicating the full policy.
 *   3. `<Plate>`, the one component that shows art: its caption always calls
 *      the picture editorial and links "AI-assisted, non-documentary" to
 *      /licensing#imagery. The country masthead, the page heading, and the home
 *      page must show their art through it.
 *
 * This validator is intentionally decoupled from the UI slice that
 * implements the disclosure: it reads the real source files and reports
 * whatever it finds. If the UI hasn't landed yet, or drifts from the
 * contract below, this fails loudly rather than being weakened to pass.
 */

import { promises as fs } from "node:fs";
import path from "node:path";

import {
  checkAboutImageryPointer,
  checkLicensingImagerySection,
  checkPlateDisclosure,
  checkUsesPlate,
  extractParagraphContaining,
  extractSectionById,
  type DisclosureIssue,
} from "../src/lib/illustrations/editorial-illustration-disclosure";

const ROOT = process.cwd();

const LICENSING_PAGE = "src/app/licensing/page.tsx";
const ABOUT_CONTENT = "content/about.md";
const PLATE_COMPONENT = "src/components/Plate.tsx";
const PLATE_USERS = [
  "src/components/factbook/FactbookHeaderStrip.tsx",
  "src/components/PageHeader.tsx",
  "src/components/home/CountryCard.tsx",
  "src/components/home/HomeGrid.tsx",
];
const ILLUSTRATION_MANIFEST = "src/lib/illustrations/illustration-manifest.generated.json";
const ABOUT_POINTER_NEEDLE = "/licensing#imagery";

async function readFile(relativePath: string): Promise<string | null> {
  try {
    return await fs.readFile(path.resolve(ROOT, relativePath), "utf8");
  } catch {
    return null;
  }
}

function printIssues(label: string, issues: DisclosureIssue[]): void {
  if (issues.length === 0) {
    console.log(`  OK  ${label}`);
    return;
  }
  console.log(`  FAIL  ${label} (${issues.length} issue${issues.length === 1 ? "" : "s"})`);
  for (const issue of issues) {
    console.log(`    - [${issue.ruleId}] ${issue.description}`);
    if (issue.match) console.log(`      matched: ${JSON.stringify(issue.match)}`);
  }
}

async function main(): Promise<void> {
  const [licensingSource, aboutSource, manifestSource] =
    await Promise.all([
      readFile(LICENSING_PAGE),
      readFile(ABOUT_CONTENT),
      readFile(ILLUSTRATION_MANIFEST),
    ]);

  let assetManifestCoverageProven = false;
  if (manifestSource) {
    const manifest = JSON.parse(manifestSource);
    assetManifestCoverageProven =
      manifest.contract === "civica-editorial-illustration-manifest/v1" &&
      manifest.summary?.assetCount === manifest.assets?.length &&
      manifest.summary?.missingPairs === 0 &&
      manifest.summary?.missingCaptions === 0;
  }

  const allIssues: DisclosureIssue[] = [];

  console.log("CLM-014 editorial-illustration disclosure\n");

  if (licensingSource === null) {
    const issue: DisclosureIssue = {
      surface: "licensing-imagery",
      ruleId: "missing-licensing-page",
      description: `${LICENSING_PAGE} does not exist.`,
    };
    printIssues(`${LICENSING_PAGE} (#imagery)`, [issue]);
    allIssues.push(issue);
  } else {
    const imagerySection = extractSectionById(licensingSource, "imagery");
    const issues = checkLicensingImagerySection(imagerySection, {
      assetManifestCoverageProven,
      completeGenerationRecords: false,
    });
    printIssues(`${LICENSING_PAGE} (#imagery)`, issues);
    allIssues.push(...issues);
  }

  for (const [file, check] of [
    [PLATE_COMPONENT, checkPlateDisclosure],
    ...PLATE_USERS.map((user) => [user, checkUsesPlate] as const),
  ] as const) {
    const source = await readFile(file);
    const issues: DisclosureIssue[] =
      source === null
        ? [{ surface: "plate", ruleId: "missing-component", description: `${file} does not exist.` }]
        : check(source);
    printIssues(file, issues);
    allIssues.push(...issues);
  }

  if (aboutSource === null) {
    const issue: DisclosureIssue = {
      surface: "about-pointer",
      ruleId: "missing-about-content",
      description: `${ABOUT_CONTENT} does not exist.`,
    };
    printIssues(ABOUT_CONTENT, [issue]);
    allIssues.push(issue);
  } else {
    const pointerParagraph = extractParagraphContaining(aboutSource, ABOUT_POINTER_NEEDLE);
    const issues = checkAboutImageryPointer(pointerParagraph);
    printIssues(ABOUT_CONTENT, issues);
    allIssues.push(...issues);
  }

  console.log(
    `\n${allIssues.length === 0 ? "PASS" : "FAIL"} — ${allIssues.length} issue${allIssues.length === 1 ? "" : "s"} across the licensing page, About, and every plate.`,
  );

  if (allIssues.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
