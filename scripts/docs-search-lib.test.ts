import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildKeywordFallbackQuery,
  buildMissingQmdNotice,
  buildQmdArgs,
  cleanSnippet,
  extractKeywordTerms,
  formatQmdHit,
  hasEmbeddedVectors,
  isCurrentDocPath,
  isHistoryDocPath,
  orderQmdCandidates,
  parseDocsSearchArgs,
  parseQmdVirtualFile,
  resolveQmdCommand,
  selectDisplayContext,
} from "./docs-search-lib";

describe("parseDocsSearchArgs", () => {
  it("parses plain query and defaults", () => {
    const res = parseDocsSearchArgs(["how", "are", "pages", "cached"]);
    assert.equal(res.query, "how are pages cached");
    assert.equal(res.history, false);
    assert.equal(res.mode, "auto");
    assert.equal(res.limit, 5);
    assert.equal(res.json, false);
    assert.equal(res.noRefresh, false);
  });

  it("parses --history, mode flags, limit, and -- separator", () => {
    const res = parseDocsSearchArgs(["--history", "--vec", "-n", "8", "--json", "--", "revalidate = 0"]);
    assert.equal(res.history, true);
    assert.equal(res.mode, "vec");
    assert.equal(res.limit, 8);
    assert.equal(res.json, true);
    assert.equal(res.query, "revalidate = 0");
  });

  it("rejects --index so global/private indexes can never be queried", () => {
    assert.throws(() => parseDocsSearchArgs(["--index", "index", "secret"]), /--index is blocked/);
    assert.throws(() => parseDocsSearchArgs(["--index=crm-knowledge", "notes"]), /--index is blocked/);
  });

  it("rejects unknown modes and invalid limits", () => {
    assert.throws(() => parseDocsSearchArgs(["--mode=bogus", "q"]), /Unknown mode/);
    assert.throws(() => parseDocsSearchArgs(["--limit=0", "q"]), /Limit must be an integer/);
    assert.throws(() => parseDocsSearchArgs(["--limit=99", "q"]), /Limit must be an integer/);
  });
});

describe("hasEmbeddedVectors and resolveQmdCommand", () => {
  it("detects embedded vectors from qmd status output", () => {
    assert.equal(hasEmbeddedVectors("Documents\n  Total: 843 files indexed\n  Vectors:  2221 embedded\n"), true);
    assert.equal(hasEmbeddedVectors("Documents\n  Total: 843 files indexed\n  Vectors:  0 embedded\n"), false);
    assert.equal(hasEmbeddedVectors(""), false);
  });

  it("chooses query when embeddings exist and search when absent", () => {
    assert.equal(resolveQmdCommand("auto", true), "query");
    assert.equal(resolveQmdCommand("auto", false), "search");
    assert.equal(resolveQmdCommand("vec", true), "vsearch");
    assert.equal(resolveQmdCommand("vec", false), "search");
    assert.equal(resolveQmdCommand("query", false), "search");
    assert.equal(resolveQmdCommand("lex", true), "search");
  });
});

describe("buildQmdArgs", () => {
  it("pins -c current by default and never passes --index", () => {
    const args = buildQmdArgs({ command: "query", query: "caching", limit: 5, history: false });
    assert.deepEqual(args, ["query", "caching", "--format", "json", "-n", "5", "-c", "current"]);
    assert.equal(args.includes("--index"), false);
  });

  it("adds -c history only when --history is requested", () => {
    const args = buildQmdArgs({ command: "search", query: "SP53", limit: 3, history: true });
    assert.deepEqual(args, ["search", "SP53", "--format", "json", "-n", "3", "-c", "current", "-c", "history"]);
  });
});

describe("keyword fallback and binary resolution", () => {
  it("extracts non-stopword terms and builds an OR fallback query", () => {
    assert.deepEqual(extractKeywordTerms("how are public pages cached and revalidated"), [
      "public",
      "pages",
      "cached",
      "revalidated",
    ]);
    assert.equal(
      buildKeywordFallbackQuery("how are public pages cached"),
      "public OR pages OR cached",
    );
    assert.equal(buildKeywordFallbackQuery("revalidate"), null);
  });

  it("orders global qmd ahead of parent node_modules/.bin shims", () => {
    const ordered = orderQmdCandidates([
      "/home/user/node_modules/.bin/qmd",
      "/home/user/.npm-global/bin/qmd",
      "/usr/local/bin/qmd",
      "/home/user/.npm-global/bin/qmd",
    ]);
    assert.deepEqual(ordered, [
      "/home/user/.npm-global/bin/qmd",
      "/usr/local/bin/qmd",
      "/home/user/node_modules/.bin/qmd",
    ]);
  });
});

describe("formatting and collection boundaries", () => {
  it("parses virtual paths, keeps most specific context, and strips diff headers", () => {
    assert.deepEqual(parseQmdVirtualFile("qmd://history/plan/DECISIONS.md"), {
      collection: "history",
      path: "plan/DECISIONS.md",
    });
    assert.equal(
      selectDisplayContext("Global.\n\nCollection.\n\nAuthoritative agent rules."),
      "Authoritative agent rules.",
    );
    assert.equal(cleanSnippet("@@ -10,4 @@ (9 before, 50 after)\nLine one\nLine two\nLine three\nLine four"), "Line one\nLine two\nLine three");
    const rendered = formatQmdHit({
      file: "qmd://history/plan/DECISIONS.md",
      line: 12,
      score: 0.84,
      context: "Global.\n\nHistorical log.",
      snippet: "@@ -11,2 @@\nDecision text",
    });
    assert.match(rendered, /^plan\/DECISIONS\.md:12 \[history\] \(84%\)/);
    assert.match(rendered, /Historical log\./);
    assert.match(rendered, /> Decision text/);
  });

  it("keeps current and history path matchers disjoint and aligned with .qmd/index.yml", () => {
    const current = [
      "AGENTS.md",
      "DESIGN.md",
      "README.md",
      "content/policies.md",
      "data/CRON-OPERATIONS.md",
      "data/migrations/README.md",
      "docs/commands.md",
      "docs/decisions/ADR-2026-001-modernization-and-rigor-boundary.md",
      "docs/agent-context/INDEX.md",
      "plan/MODERNIZATION-PLAN.md",
      "plan/current-handoff.md",
      "plan/2026-12-25-overhaul-plan.md",
      "public/fonts/README.md",
    ];
    for (const file of current) {
      assert.equal(isCurrentDocPath(file), true, `${file} should be current`);
      assert.equal(isHistoryDocPath(file), false, `${file} must not be history`);
    }

    const history = [
      "plan/DECISIONS.md",
      "plan/evidence/EXP-001/README.md",
      "plan/research/notes.md",
      "data/releases/atlas-2026-07-11/g2-rc1/CHANGELOG.md",
      "docs/agent-context/legacy-memory/2026-12-13-modernization/memory-decisions.md",
      "docs/archive/blog/shape-of-a-parliament.md",
      "docs/phase-5-10-deployment-plan.md",
      "docs/taxonomy-v2-gap-analysis.md",
    ];
    for (const file of history) {
      assert.equal(isCurrentDocPath(file), false, `${file} must not be current`);
      assert.equal(isHistoryDocPath(file), true, `${file} should be history`);
    }

    assert.equal(isCurrentDocPath("README.template.md"), false);
    assert.equal(isHistoryDocPath("README.template.md"), false);
  });

  it("includes plain install guidance and rg fallback command when QMD is missing", () => {
    const notice = buildMissingQmdNotice("how are pages cached", false);
    assert.match(notice, /npm install -g @tobilu\/qmd/);
    assert.match(notice, /npm run docs:embed/);
    assert.match(notice, /rg -n -i/);
  });
});
