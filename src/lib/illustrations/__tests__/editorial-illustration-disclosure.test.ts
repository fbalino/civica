import assert from "node:assert/strict";
import { test } from "node:test";

import {
  checkAboutImageryPointer,
  checkLicensingImagerySection,
  checkPlateDisclosure,
  checkUsesPlate,
  extractParagraphContaining,
  extractSectionById,
  findDocumentaryLanguage,
  findFalseCompleteManifestClaim,
  findFalseCompleteQaClaim,
  findPermissiveReuseGrant,
} from "../editorial-illustration-disclosure";

// ---------------------------------------------------------------------------
// Fixtures. PASSING_* fixtures describe the exact structural/text contract
// the UI slice must implement; FAILING_* fixtures each violate exactly one
// rule so a fix to one never silently masks another.
// ---------------------------------------------------------------------------

const PASSING_LICENSING_SECTION = `
      <section id="imagery" className="editorial-section">
        <SectionHeader
          eyebrow="Imagery"
          title="Country and territory engravings"
          dek="Civica's hero engravings are AI-assisted editorial illustrations, not documentary photographs."
        />

        <p>
          These images are AI-assisted editorial illustrations produced for
          Civica's almanac design language — they are not photographs.
        </p>

        <p>
          Civica does not currently retain a complete per-asset generation
          record for the launch corpus of country and territory engravings.
          Assets created or replaced going forward retain that record.
        </p>

        <p>
          Automated checks currently cover defined technical properties.
          Human visual review of what each engraving depicts is being
          strengthened over time; it is not yet complete or independently
          audited. If you notice a wrong landmark, use the contact form and
          we will investigate and correct it.
        </p>

        <p>
          Display of these engravings on Civica Atlas is authorized by
          Civica. Civica does not currently grant a separate license for
          third-party reuse of editorial illustrations outside the site.
        </p>
      </section>

      <section id="code" className="editorial-section">
        <p>Repository terms.</p>
      </section>
`;

const PASSING_LICENSING_PAGE = `
export default function LicensingPage() {
  return (
    <EditorialPage title="Licensing">
      <section id="source-licenses" className="editorial-section">
        <p>Source license summary.</p>
      </section>
${PASSING_LICENSING_SECTION}
    </EditorialPage>
  );
}
`;

const PASSING_ABOUT_MD = `## Open and free {#open-and-free}

Civica Atlas is built to be a free, open reference.

Country and territory hero images are AI-assisted editorial illustrations, not photographs; see the [imagery policy](/licensing#imagery) for tools, records, review, and reuse rights.

## Next section {#next}

More prose here.
`;

const PASSING_PLATE = `
export function Plate({ src, darkSrc, caption, kind }) {
  return (
    <figure className="plate">
      <ThemedDecorativeImage src={src} darkSrc={darkSrc} />
      <figcaption>
        {caption ? sentence(caption) : null}
        Editorial {kind},{" "}
        <Link href="/licensing#imagery">AI-assisted, non-documentary</Link>.
      </figcaption>
    </figure>
  );
}
`;

// ---------------------------------------------------------------------------
// extractSectionById / extractParagraphContaining
// ---------------------------------------------------------------------------

test("extractSectionById finds the section and stops at the next sibling section", () => {
  const section = extractSectionById(PASSING_LICENSING_PAGE, "imagery");
  assert.ok(section);
  assert.match(section!, /Editorial illustrations|editorial illustrations/);
  assert.doesNotMatch(section!, /id="code"/);
});

test("extractSectionById returns null when the id is absent", () => {
  assert.equal(extractSectionById(PASSING_LICENSING_PAGE, "missing-id"), null);
});

test("extractParagraphContaining scopes to the blank-line-delimited paragraph", () => {
  const paragraph = extractParagraphContaining(PASSING_ABOUT_MD, "/licensing#imagery");
  assert.ok(paragraph);
  assert.match(paragraph!, /^Country and territory hero images/);
  assert.doesNotMatch(paragraph!, /Open and free/);
});

test("extractParagraphContaining returns null when the needle is absent", () => {
  assert.equal(extractParagraphContaining(PASSING_ABOUT_MD, "/nonexistent"), null);
});

// ---------------------------------------------------------------------------
// checkLicensingImagerySection — the passing fixture must be issue-free
// ---------------------------------------------------------------------------

test("checkLicensingImagerySection accepts the full passing policy", () => {
  const section = extractSectionById(PASSING_LICENSING_PAGE, "imagery");
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.deepEqual(issues, []);
});

test("checkLicensingImagerySection reports a missing anchor as a single clear issue", () => {
  const issues = checkLicensingImagerySection(null, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].ruleId, "missing-imagery-anchor");
});

test("checkLicensingImagerySection flags a missing tools statement", () => {
  const section = PASSING_LICENSING_SECTION.replaceAll("AI-assisted", "computer-assisted");
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(issues.some((i) => i.ruleId === "missing-tools-statement"), JSON.stringify(issues));
});

test("checkLicensingImagerySection flags a missing records-incompleteness disclosure", () => {
  const section = PASSING_LICENSING_SECTION.replace(
    /Civica does not currently retain a complete per-asset generation\s*\n\s*record for the launch corpus of country and territory engravings\.\s*\n\s*Assets created or replaced going forward retain that record\./,
    "Civica retains generation records for its engravings.",
  );
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(
    issues.some((i) => i.ruleId === "missing-records-incompleteness-disclosure"),
    JSON.stringify(issues),
  );
});

test("checkLicensingImagerySection flags a false complete-manifest claim when no manifest exists", () => {
  const section = PASSING_LICENSING_SECTION.replace(
    /Civica does not currently retain a complete per-asset generation[\s\S]*?retain that record\./,
    "Civica retains a complete generation record for every engraving in the corpus.",
  );
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(
    issues.some((i) => i.ruleId === "false-complete-manifest-claim"),
    JSON.stringify(issues),
  );
});

test("checkLicensingImagerySection can allow a complete-manifest claim only after coverage is proven", () => {
  const section = PASSING_LICENSING_SECTION.replace(
    /Civica does not currently retain a complete per-asset generation[\s\S]*?retain that record\./,
    "Civica retains a complete generation record for every engraving in the corpus.",
  );
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: true, completeGenerationRecords: true });
  assert.ok(!issues.some((i) => i.ruleId === "false-complete-manifest-claim"), JSON.stringify(issues));
});

test("checkLicensingImagerySection flags a false complete-QA claim", () => {
  const section = `${PASSING_LICENSING_SECTION}\n<p>The launch corpus is fully audited.</p>`;
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(issues.some((i) => i.ruleId === "false-complete-qa-claim"), JSON.stringify(issues));
});

test("checkLicensingImagerySection flags a missing correction path", () => {
  const section = PASSING_LICENSING_SECTION
    .replace("contact form", "feedback channel")
    .replace("investigate and correct it", "address it");
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(issues.some((i) => i.ruleId === "missing-correction-path"), JSON.stringify(issues));
});

test("checkLicensingImagerySection flags a missing conservative reuse-rights statement", () => {
  const section = PASSING_LICENSING_SECTION.replace(
    /Civica does not currently grant a separate license for\s*\n\s*third-party reuse of editorial illustrations outside the site\./,
    "Reach out with questions.",
  );
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(
    issues.some((i) => i.ruleId === "missing-conservative-reuse-statement"),
    JSON.stringify(issues),
  );
});

test("checkLicensingImagerySection flags a permissive reuse grant contrary to the conservative posture", () => {
  const section = `${PASSING_LICENSING_SECTION}\n<p>These illustrations are free to reuse for any purpose.</p>`;
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(
    issues.some((i) => i.ruleId === "permissive-reuse-grant:free-to-reuse"),
    JSON.stringify(issues),
  );
});

test("checkLicensingImagerySection does not flag the negated reuse-rights sentence as a permissive grant", () => {
  const section = PASSING_LICENSING_SECTION;
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(!issues.some((i) => i.ruleId.startsWith("permissive-reuse-grant")), JSON.stringify(issues));
});

test("checkLicensingImagerySection flags documentary-photograph language", () => {
  const section = `${PASSING_LICENSING_SECTION}\n<p>Each engraving is an actual photograph of the landmark.</p>`;
  const issues = checkLicensingImagerySection(section, { assetManifestCoverageProven: false, completeGenerationRecords: false });
  assert.ok(
    issues.some((i) => i.ruleId === "documentary-language:is-a-photograph"),
    JSON.stringify(issues),
  );
});

test("checkLicensingImagerySection does not flag negated documentary language (\"not photographs\")", () => {
  const issues = findDocumentaryLanguage("These are editorial illustrations, not photographs of the landmark.");
  assert.deepEqual(issues, []);
});

// ---------------------------------------------------------------------------
// findFalseCompleteManifestClaim / findFalseCompleteQaClaim (direct)
// ---------------------------------------------------------------------------

test("findFalseCompleteManifestClaim ignores a negated (honest) claim", () => {
  const issues = findFalseCompleteManifestClaim(
    "Civica does not currently retain a complete generation record for every asset.",
    false,
  );
  assert.deepEqual(issues, []);
});

test("findFalseCompleteManifestClaim flags an affirmative claim when no manifest exists", () => {
  const issues = findFalseCompleteManifestClaim(
    "Every engraving has a complete manifest documenting its creation.",
    false,
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].ruleId, "false-complete-manifest-claim");
});

test("findFalseCompleteQaClaim flags an unhedged completeness claim", () => {
  const issues = findFalseCompleteQaClaim("Every engraving has undergone comprehensive human review of every image.");
  assert.equal(issues.length, 1);
});

// ---------------------------------------------------------------------------
// findPermissiveReuseGrant
// ---------------------------------------------------------------------------

test("findPermissiveReuseGrant ignores a negated CC-BY mention", () => {
  const issues = findPermissiveReuseGrant("Civica does not offer a CC-BY license for these illustrations.");
  assert.deepEqual(issues, []);
});

test("findPermissiveReuseGrant flags an affirmative CC-BY grant", () => {
  const issues = findPermissiveReuseGrant("These illustrations are released under CC-BY.");
  assert.equal(issues.length, 1);
  assert.equal(issues[0].ruleId, "permissive-reuse-grant:cc-by-grant");
});

// ---------------------------------------------------------------------------
// checkAboutImageryPointer
// ---------------------------------------------------------------------------

test("checkAboutImageryPointer accepts the passing short pointer", () => {
  const paragraph = extractParagraphContaining(PASSING_ABOUT_MD, "/licensing#imagery");
  const issues = checkAboutImageryPointer(paragraph);
  assert.deepEqual(issues, []);
});

test("checkAboutImageryPointer reports a missing pointer as a single clear issue", () => {
  const issues = checkAboutImageryPointer(null);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].ruleId, "missing-about-pointer");
});

test("checkAboutImageryPointer flags a pointer missing the AI-assisted disclosure language", () => {
  const paragraph = "Country and territory hero images have provenance notes; see [imagery policy](/licensing#imagery).";
  const issues = checkAboutImageryPointer(paragraph);
  assert.ok(
    issues.some((i) => i.ruleId === "missing-illustration-disclosure-language"),
    JSON.stringify(issues),
  );
});

test("checkAboutImageryPointer flags a paragraph that duplicates the full policy instead of pointing to it", () => {
  const longParagraph = `Country and territory hero images are AI-assisted editorial illustrations, not photographs. ${"Civica does not currently retain a complete per-asset generation record for the launch corpus, and automated checks cover defined technical properties while human visual review is being strengthened over time. ".repeat(3)} See [imagery policy](/licensing#imagery).`;
  const issues = checkAboutImageryPointer(longParagraph);
  assert.ok(issues.some((i) => i.ruleId === "about-pointer-too-long"), JSON.stringify(issues));
});

test("checkAboutImageryPointer flags a paragraph missing the /licensing#imagery link", () => {
  const issues = checkAboutImageryPointer("These are AI-assisted editorial illustrations.");
  assert.ok(issues.some((i) => i.ruleId === "missing-licensing-imagery-link"), JSON.stringify(issues));
});

// ---------------------------------------------------------------------------
// checkPlateDisclosure, checkUsesPlate
// ---------------------------------------------------------------------------

const ruleIds = (source: string) => checkPlateDisclosure(source).map((issue) => issue.ruleId);

test("a plate that always discloses its picture passes", () => {
  assert.deepEqual(ruleIds(PASSING_PLATE), []);
});

test("a plate fails when its caption drops, or only sometimes shows, the disclosure", () => {
  const link = '<Link href="/licensing#imagery">AI-assisted, non-documentary</Link>.';
  assert.deepEqual(ruleIds(PASSING_PLATE.replace("Editorial {kind}", "{kind}")), ["missing-editorial-label"]);
  assert.deepEqual(ruleIds(PASSING_PLATE.replace(link, "")), ["missing-ai-assisted-link"]);
  assert.deepEqual(ruleIds(PASSING_PLATE.replace(link, `{caption && ${link}}`)), ["missing-ai-assisted-link"]);
  assert.deepEqual(ruleIds(PASSING_PLATE.replace("AI-assisted, non-documentary", "Learn more")), ["missing-ai-assisted-link"]);
  assert.deepEqual(ruleIds(PASSING_PLATE.replace("/licensing#imagery", "/about")), ["missing-ai-assisted-link"]);
});

test("a plate fails when the caption leaves the figure or the drawing is announced", () => {
  assert.deepEqual(ruleIds(PASSING_PLATE.replace("</figure>", "").replace("<figcaption>", "</figure><figcaption>")), [
    "missing-caption-block",
  ]);
  assert.deepEqual(ruleIds(PASSING_PLATE.replace("<ThemedDecorativeImage", "<img alt={caption}")), ["art-not-decorative"]);
});

test("a component may only show art through a plate", () => {
  assert.deepEqual(checkUsesPlate("<header><Plate src={src} /></header>"), []);
  for (const source of ["<header><ThemedDecorativeImage src={src} /></header>", "<Plate /><ThemedDecorativeImage />"]) {
    assert.deepEqual(checkUsesPlate(source).map((issue) => issue.ruleId), ["art-outside-plate"]);
  }
});
