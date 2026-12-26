import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildMissingQmdNotice,
  buildQmdArgs,
  cleanSnippet,
  extractKeywordTerms,
  formatQmdHit,
  fuseRankingsRrf,
  hasEmbeddedVectors,
  isCurrentDocPath,
  isHistoryDocPath,
  orderQmdCandidates,
  parseCurrentCollectionChanges,
  parseDocsSearchArgs,
  parseQmdVirtualFile,
  rankDocumentsBm25,
  resolveQmdCommand,
  selectDisplayContext,
  shouldRefreshCurrentEmbeddings,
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

  it("parses --history, --fast, mode flags, limit, and -- separator", () => {
    const res = parseDocsSearchArgs(["--history", "--fast", "-n", "8", "--json", "--", "revalidate = 0"]);
    assert.equal(res.history, true);
    assert.equal(res.mode, "fast");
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

describe("embedding status and incremental refresh", () => {
  it("detects embedded vectors from qmd status output", () => {
    assert.equal(hasEmbeddedVectors("Documents\n  Total: 846 files indexed\n  Vectors:  2270 embedded\n"), true);
    assert.equal(hasEmbeddedVectors("Documents\n  Total: 846 files indexed\n  Vectors:  0 embedded\n"), false);
  });

  it("parses current-only change counts from qmd update output", () => {
    const sample = [
      "[1/2] current ({AGENTS.md})",
      "Indexed: 2 new, 3 updated, 49 unchanged, 0 removed",
      "[2/2] history ({plan/**/*.md})",
      "Indexed: 4 new, 1 updated, 787 unchanged, 0 removed",
    ].join("\n");
    assert.equal(parseCurrentCollectionChanges(sample), 5);

    const unchanged = sample.replace("2 new, 3 updated", "0 new, 0 updated");
    assert.equal(parseCurrentCollectionChanges(unchanged), 0);
  });

  it("refreshes current embeddings only when present, changed, and not skipped", () => {
    assert.equal(shouldRefreshCurrentEmbeddings(true, 2, false), true);
    assert.equal(shouldRefreshCurrentEmbeddings(true, 0, false), false);
    assert.equal(shouldRefreshCurrentEmbeddings(false, 2, false), false);
    assert.equal(shouldRefreshCurrentEmbeddings(true, 2, true), false);
  });

  it("chooses query for auto/fast with embeddings and search otherwise", () => {
    assert.equal(resolveQmdCommand("auto", true), "query");
    assert.equal(resolveQmdCommand("fast", true), "query");
    assert.equal(resolveQmdCommand("vec", true), "vsearch");
    assert.equal(resolveQmdCommand("auto", false), "search");
    assert.equal(resolveQmdCommand("lex", true), "search");
  });
});

describe("BM25 ranking and RRF fusion", () => {
  it("ranks a concise focused guide above a long doc with incidental mentions", () => {
    const docs = [
      {
        file: "docs/agent-context/data.md",
        content: "# Database rules\nAsk the owner before running any sync script against the database.\n",
      },
      {
        file: "data/long-runbook.md",
        content: `Runbook intro.\n${"Unrelated operational prose about pipelines and alerts.\n".repeat(40)}Mention sync once and database once.\n`,
      },
    ];
    const hits = rankDocumentsBm25(docs, "may I run a sync script against the database", 5);
    assert.equal(hits[0]?.file, "docs/agent-context/data.md");
    assert.equal(hits[0]?.line, 2);
  });

  it("fuses BM25 and QMD rankings with reciprocal rank fusion", () => {
    const bm25 = [
      { file: "docs/agent-context/data.md", score: 4.2, line: 8, snippet: "Ask before sync" },
      { file: "data/OPERATIONAL-RUNBOOKS.md", score: 2.1, line: 12, snippet: "Breakage runbook" },
    ];
    const qmd = [
      { file: "qmd://current/data/OPERATIONAL-RUNBOOKS.md", line: 10, score: 0.85, context: "Runbooks.", snippet: "@@ -9,2 @@\nRunbook" },
      { file: "qmd://current/docs/agent-context/data.md", line: 7, score: 0.80, context: "Data rules.", snippet: "@@ -6,2 @@\nData rules" },
      { file: "qmd://current/AGENTS.md", line: 28, score: 0.72, context: "Agent rules.", snippet: "@@ -27,2 @@\nAsk owner" },
    ];
    const fused = fuseRankingsRrf(bm25, qmd, 3);
    assert.equal(fused.length, 3);
    assert.equal(fused[0]?.file, "qmd://current/data/OPERATIONAL-RUNBOOKS.md");
    assert.equal(fused[1]?.file, "qmd://current/docs/agent-context/data.md");
    assert.equal(fused[2]?.file, "qmd://current/AGENTS.md");
    assert.equal(fused[0]?.context, "Runbooks.");
  });
});

describe("buildQmdArgs and binary resolution", () => {
  it("pins -c current by default, supports --no-rerank, and never passes --index", () => {
    assert.deepEqual(
      buildQmdArgs({ command: "query", query: "caching", limit: 5, history: false, noRerank: true }),
      ["query", "--no-rerank", "caching", "--format", "json", "-n", "5", "-c", "current"],
    );
    assert.deepEqual(
      buildQmdArgs({ command: "query", query: "SP53", limit: 3, history: true }),
      ["query", "SP53", "--format", "json", "-n", "3", "-c", "current", "-c", "history"],
    );
  });

  it("extracts non-stopword terms and orders global qmd ahead of node_modules/.bin shims", () => {
    assert.deepEqual(extractKeywordTerms("how are public pages cached and revalidated"), [
      "public",
      "pages",
      "cached",
      "revalidated",
    ]);
    assert.deepEqual(
      orderQmdCandidates([
        "/home/user/node_modules/.bin/qmd",
        "/home/user/.npm-global/bin/qmd",
        "/usr/local/bin/qmd",
        "/home/user/.npm-global/bin/qmd",
      ]),
      [
        "/home/user/.npm-global/bin/qmd",
        "/usr/local/bin/qmd",
        "/home/user/node_modules/.bin/qmd",
      ],
    );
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
    assert.equal(cleanSnippet("@@ -10,4 @@\nLine one\nLine two\nLine three\nLine four"), "Line one\nLine two\nLine three");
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

  it("keeps current and history matchers disjoint and excludes moved/noise docs from current", () => {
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
      "docs/agent-context/data.md",
      "docs/agent-context/pages.md",
      "plan/current-handoff.md",
      "plan/2026-12-25-overhaul-plan.md",
      "public/fonts/README.md",
    ];
    for (const file of current) {
      assert.equal(isCurrentDocPath(file), true, `${file} should be current`);
      assert.equal(isHistoryDocPath(file), false, `${file} must not be history`);
    }

    const history = [
      "plan/MODERNIZATION-PLAN.md",
      "plan/DECISIONS.md",
      "plan/evidence/EXP-001/README.md",
      "data/migrations/CHANGELOG.md",
      "data/releases/atlas-2026-07-11/g2-rc1/CHANGELOG.md",
      "docs/agent-context/legacy-memory/2026-12-13-modernization/memory-decisions.md",
      "docs/archive/blog/shape-of-a-parliament.md",
      "docs/future-proposals.md",
      "docs/v2-future-proposals.md",
      "docs/phase-5-10-deployment-plan.md",
      "docs/taxonomy-v2-gap-analysis.md",
    ];
    for (const file of history) {
      assert.equal(isCurrentDocPath(file), false, `${file} must not be current`);
      assert.equal(isHistoryDocPath(file), true, `${file} should be history`);
    }

    assert.equal(isCurrentDocPath("docs/agent-context/search.md"), false);
    assert.equal(isHistoryDocPath("docs/agent-context/search.md"), false);
  });

  it("includes plain install guidance and rg alternative when QMD is missing", () => {
    const notice = buildMissingQmdNotice("how are pages cached", false);
    assert.match(notice, /npm install -g @tobilu\/qmd/);
    assert.match(notice, /npm run docs:embed/);
    assert.match(notice, /rg -n -i/);
  });
});
