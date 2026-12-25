/**
 * EXP-002 — the executable map from every live UI pattern to its canonical
 * design-system token, primitive, composition, class, or approved exception.
 *
 * DESIGN.md is the prose specification; this module is the machine-checkable
 * inventory. `validateUiPatternMap()` proves that every canonical binding named
 * here actually exists in the codebase (a referenced token is defined in the
 * token blocks, a primitive file exists, a class is declared in a stylesheet),
 * so the map cannot silently reference a phantom, and that all fourteen
 * required pattern families are covered. Any pattern with no canonical binding
 * must be flagged `unmatched` and name the follow-up task that will canonicalize
 * it — the "unmatched patterns become explicit design-system tasks" clause.
 *
 * This is the doc-concepts pattern (src/lib/docs/doc-concepts.ts) applied to UI
 * patterns, and the source of truth the EXP-028 blind visual audit checks live
 * surfaces against.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";

/** How a live pattern is satisfied by the design system. */
export type CanonicalKind =
  | "token" // resolves entirely from design tokens
  | "primitive" // a shared React component
  | "composition" // a documented arrangement of primitives/classes
  | "class" // a shared editorial CSS class
  | "approved-exception"; // a deliberate, documented deviation

export interface UiPattern {
  /** Human name of the live pattern. */
  pattern: string;
  kind: CanonicalKind;
  /** `var(--x)` or bare `--x` token names this pattern must resolve from. */
  tokens?: string[];
  /** Repo-relative primitive component files that own this pattern. */
  primitives?: string[];
  /** Shared CSS class names (without the leading dot). */
  classes?: string[];
  /** One-line rationale / canonical reference. */
  note: string;
  /** True when no canonical binding exists yet. */
  unmatched?: boolean;
  /** Required when `unmatched` or `approved-exception`: the task that owns it. */
  followUpTaskId?: string;
}

export interface UiPatternFamily {
  family: string;
  patterns: UiPattern[];
}

/**
 * The fourteen pattern families EXP-002 must cover, verbatim from the task.
 */
export const REQUIRED_FAMILIES = [
  "typography",
  "spacing",
  "colors",
  "elevation",
  "forms",
  "tabs",
  "tables",
  "charts",
  "maps",
  "disclosures",
  "data states",
  "navigation",
  "overlays",
  "editorial layouts",
] as const;

export const UI_PATTERN_MAP: UiPatternFamily[] = [
  {
    family: "typography",
    patterns: [
      {
        pattern: "Headings",
        kind: "token",
        tokens: ["--font", "--weight-head", "--text-56", "--track-display"],
        note: "One family; headings are --weight-head and large ones are set tighter.",
      },
      {
        pattern: "Text, labels, numbers",
        kind: "token",
        tokens: ["--text-16", "--text-14", "--weight-label", "--lead-text"],
        note: "Sentence case, never capitals or wide tracking. Aligned numbers use tabular-nums.",
      },
      {
        pattern: "Literal code / API snippets",
        kind: "token",
        tokens: ["--font-code"],
        note: "Monospace via --font-code ONLY for code/curl/endpoint paths.",
      },
    ],
  },
  {
    family: "spacing",
    patterns: [
      {
        pattern: "Layout and component spacing",
        kind: "token",
        tokens: ["--s-1", "--s-4", "--s-16"],
        note: "The --s-* scale, named in steps of 4px; no magic-number margins or padding.",
      },
      {
        pattern: "Clearance under a docked strip",
        kind: "token",
        tokens: ["--bar", "--s-4"],
        note: "html sets scroll-padding-top once in styles/base.css from --docked-bar-height; elements add no offset of their own.",
      },
    ],
  },
  {
    family: "colors",
    patterns: [
      {
        pattern: "Surface / ink / line roles",
        kind: "token",
        tokens: ["--surface-page", "--surface-raised", "--ink-1", "--ink-2", "--rule-hair", "--accent"],
        note: "Role tokens only; a raw colour belongs in a token block.",
      },
      {
        pattern: "Status colors",
        kind: "token",
        tokens: ["--status-warning", "--source-live"],
        note: "State of a system, a form, or a source; never of a country.",
      },
      {
        pattern: "Data palette by role",
        kind: "token",
        tokens: ["--class-lib", "--form-parl", "--branch-exec", "--publisher-wb", "--series-1", "--party-1", "--seq-1", "--here", "--nodata"],
        note: "Classes, forms, branches, publishers, series, parties, and amounts. Names, never verdicts; measured by palette.test.ts.",
      },
    ],
  },
  {
    family: "elevation",
    patterns: [
      {
        pattern: "Lines instead of shadows",
        kind: "token",
        tokens: ["--hair", "--stroke", "--surface-tip"],
        note: "Nothing casts a shadow. A hairline separates; a floating surface has a line of ink around it.",
      },
    ],
  },
  {
    family: "forms",
    patterns: [
      {
        pattern: "Search fields",
        kind: "primitive",
        primitives: ["src/components/CountrySearchCombobox.tsx", "src/components/editorial/SearchField.tsx"],
        classes: ["search-field"],
        note: "One box with a leading magnifier: the combobox for a country, SearchField for what is on the page.",
      },
      {
        pattern: "Fields, choices, and filters",
        kind: "primitive",
        primitives: ["src/components/editorial/Field.tsx", "src/components/editorial/MultiSelect.tsx", "src/components/editorial/Toggle.tsx"],
        classes: ["field", "choice", "filters", "toggle"],
        note: "Every field has a label, and its hint and error are tied to it. Select is the browser's own control.",
      },
      {
        pattern: "Buttons and links that look like them",
        kind: "primitive",
        primitives: ["src/components/editorial/Button.tsx"],
        classes: ["btn", "icon-button"],
        note: "primary, secondary, quiet, danger, text. The btn class is written nowhere else.",
      },
    ],
  },
  {
    family: "tabs",
    patterns: [
      {
        pattern: "Country / atlas tab bar",
        kind: "primitive",
        primitives: ["src/components/country/CountryTabBar.tsx"],
        note: "The three pages of a country, in the same strip as SectionNav.",
      },
      {
        pattern: "Mutually-exclusive view toggles",
        kind: "primitive",
        primitives: ["src/components/editorial/SegmentedControl.tsx"],
        note: "One choice of a few, always visible; the pressed one is filled.",
      },
      {
        pattern: "Views of one thing in one place",
        kind: "primitive",
        primitives: ["src/components/editorial/Tabs.tsx"],
        note: "Real tabs with their panels. A choice that changes a figure is a SegmentedControl.",
      },
    ],
  },
  {
    family: "tables",
    patterns: [
      {
        pattern: "Structured data tables",
        kind: "primitive",
        primitives: ["src/components/editorial/DataTable.tsx"],
        classes: ["data-table"],
        note: "DataTable orders rows, drops the least important columns first, and stacks words on a phone. Table is the same look for one written by hand.",
      },
      {
        pattern: "Editorial prose tables",
        kind: "class",
        classes: ["editorial-section"],
        note: "Tables inside .editorial-section inherit correct typography automatically.",
      },
    ],
  },
  {
    family: "charts",
    patterns: [
      {
        pattern: "Legislature hemicycle (canonical SVG reference)",
        kind: "primitive",
        primitives: ["src/components/factbook/FactbookLegislatureChart.tsx"],
        note: "Gives way to SeatChart in the chart kit as pages are rebuilt.",
      },
      {
        pattern: "PCA scree / trend / ideology charts",
        kind: "primitive",
        primitives: [
          "src/components/methodology/EigenvalueChart.tsx",
          "src/components/ci/IndicatorTrendChart.tsx",
          "src/components/parties/IdeologyCompass.tsx",
        ],
        note: "Drawn before the chart kit; they give way to it as pages are rebuilt.",
      },
      {
        pattern: "Experimental country score marker",
        kind: "primitive",
        primitives: ["src/components/editorial/ScorePosition.tsx"],
        note: "Neutral sequential-blue marker; never letter grades, verdicts, or traffic-light colors.",
      },
    ],
  },
  {
    family: "maps",
    patterns: [
      {
        pattern: "Interactive world / country maps",
        kind: "primitive",
        primitives: ["src/components/atlas/AtlasWorldMap.tsx"],
        tokens: ["--map-label-fg", "--map-label-halo"],
        note: "MapLibre with a screen-space label layer; theme-independent label fg/halo tokens. Provider attribution rendered beside the tile.",
      },
    ],
  },
  {
    family: "disclosures",
    patterns: [
      {
        pattern: "Provenance markers",
        kind: "primitive",
        primitives: ["src/components/SourceDot.tsx"],
        note: "Every data point carries its source: a SourceCard, a SourceMark, or a SourceDot (filled live / open frozen); never hand-rolled.",
      },
      {
        pattern: "Art and its disclosure",
        kind: "primitive",
        primitives: ["src/components/Plate.tsx"],
        classes: ["plate"],
        note: "Framed and captioned, never behind words; every plate says the art is AI-assisted and links /licensing#imagery.",
      },
      {
        pattern: "Inline info / estimate tooltips",
        kind: "primitive",
        primitives: ["src/components/editorial/Tooltip.tsx"],
        classes: ["tooltip"],
        note: "Canonical instant Tooltip / InfoTip instead of native title attributes.",
      },
      {
        pattern: "Displayed-value origin (Civica calculation / publisher rule)",
        kind: "primitive",
        primitives: ["src/components/provenance/ValueOriginNote.tsx"],
        classes: ["value-origin-note"],
        note: "Every non-publisher value beside a publisher's name renders ValueOriginNote (publisher-attribution/v1); never a hand-rolled label.",
      },
    ],
  },
  {
    family: "data states",
    patterns: [
      {
        pattern: "Observed / absence / disputed / withheld values",
        kind: "primitive",
        primitives: ["src/components/DataValueState.tsx"],
        note: "DataValueState renders all seven availability states; preserves observed zeroes; never an em dash/blank substitute.",
      },
      {
        pattern: "Names and states",
        kind: "primitive",
        primitives: ["src/components/editorial/Tag.tsx"],
        note: "Tag names a version or a kind in a thin frame, or a state with a small mark. It is never pressed.",
      },
      {
        pattern: "Messages about the page, and asides",
        kind: "primitive",
        primitives: ["src/components/editorial/Notice.tsx"],
        note: "Notice when the state of the page changes how to read it; Note for a limit or a method.",
      },
      {
        pattern: "Empty state",
        kind: "primitive",
        primitives: ["src/components/editorial/Notice.tsx"],
        note: "EmptyState says what is missing and why; a module must not silently disappear (see ATL-018).",
        followUpTaskId: "ATL-018",
      },
    ],
  },
  {
    family: "navigation",
    patterns: [
      {
        pattern: "Header menus",
        kind: "primitive",
        primitives: ["src/components/NavDropdown.tsx", "src/components/NavLinks.tsx"],
        classes: ["nav-dropdown-menu"],
        note: "A disclosure with plain links. The destinations live in the four nav item modules, read by desktop and phone alike.",
      },
      {
        pattern: "Phone menu and header search",
        kind: "primitive",
        primitives: ["src/components/MobileNav.tsx", "src/components/HeaderSearch.tsx"],
        classes: ["site-menu", "header-panel"],
        note: "Panels under the bar run by useHeaderPanel: Escape, arrival, and same-page links close them, and the menu takes the page behind it out of reach.",
      },
      {
        pattern: "Sections of a page",
        kind: "primitive",
        primitives: ["src/components/SectionNav.tsx", "src/components/editorial/ReaderSidebar.tsx"],
        classes: ["section-nav"],
        note: "SectionNav is the strip at the top edge; ReaderSidebar is the contents beside a document.",
      },
      {
        pattern: "A–Z country directory",
        kind: "primitive",
        primitives: ["src/components/country/CountryDirectory.tsx"],
        note: "Canonical directory shared by /country, /governance-evidence, and the /design-system demo; never a page-local link grid.",
      },
    ],
  },
  {
    family: "overlays",
    patterns: [
      {
        pattern: "Cards and dialogs over the page",
        kind: "primitive",
        primitives: ["src/components/editorial/Popover.tsx", "src/components/editorial/Sheet.tsx"],
        classes: ["popover", "sheet"],
        note: "Popover for details about one thing, a bottom sheet on a phone; Sheet is the only modal, the browser's own dialog.",
      },
      {
        pattern: "Popovers / modals / toasts stacking",
        kind: "token",
        tokens: ["--z-popover", "--z-overlay", "--z-modal", "--z-toast"],
        note: "Stacking-order tokens instead of raw integers; overlays portal to body to escape overflow clips.",
      },
      {
        pattern: "Motion / transitions",
        kind: "token",
        tokens: ["--duration-quick", "--duration-draw", "--ease-out", "--ease-in-out"],
        note: "Motion tokens and the shared keyframes in styles/motion.css; all nonessential motion respects prefers-reduced-motion (see EXP-022).",
        followUpTaskId: "EXP-022",
      },
    ],
  },
  {
    family: "editorial layouts",
    patterns: [
      {
        pattern: "Container widths",
        kind: "class",
        tokens: ["--page", "--margin", "--width-text"],
        classes: [
          "editorial-page",
          "methodology-layout",
          "page",
        ],
        note: "Pick a documented layout row (DESIGN.md table); never invent a page width. Multi-section documents use methodology-layout + ReaderSidebar.",
      },
      {
        pattern: "Page heading",
        kind: "primitive",
        primitives: ["src/components/PageHeader.tsx"],
        classes: ["page-header"],
        note: "PageHeader opens every page that is not a document or a country: title, sentence or plate, tools. Nothing above the title but breadcrumbs.",
      },
      {
        pattern: "Editorial section / card / filter / footer classes",
        kind: "class",
        classes: [
          "editorial-section",
          "editorial-card",
          "editorial-filter-bar",
          "editorial-footer-nav",
        ],
        note: "Reader pages compose the shared shell and primitive classes; no per-page <style> block for layout/type/filter/card. Page-local styling cleanup is EXP-004.",
        followUpTaskId: "EXP-004",
      },
      {
        pattern: "Markdown reader prose",
        kind: "primitive",
        primitives: ["src/components/content/MarkdownContent.tsx"],
        note: "content/*.md rendered via MarkdownContent inside .editorial-section for automatic editorial typography.",
      },
    ],
  },
];

/* ────────────────────────────────────────────────────────────────
 * Validation
 * ──────────────────────────────────────────────────────────────── */

/** Files that may define design tokens (`--x: …`). */
const TOKEN_SOURCES = ["src/app/styles/tokens.css"];

export interface UiPatternMapDeps {
  readFile: (path: string) => string;
  fileExists: (path: string) => boolean;
  /** Every project stylesheet, scanned for shared class declarations. */
  stylesheets: () => string[];
}

const realDeps: UiPatternMapDeps = {
  readFile: (path) => readFileSync(path, "utf8"),
  fileExists: (path) => existsSync(path),
  stylesheets: () =>
    readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".css"))
      .map((file) => `src/${file}`),
};

function bareToken(t: string): string {
  const m = t.match(/--[\w-]+/);
  return m ? m[0] : t;
}

/**
 * Returns a list of errors; an empty array means the map is internally
 * consistent and every canonical binding it names exists. Pure aside from the
 * injected `deps` (defaults to real fs), so tests can feed a seeded map / stub
 * filesystem.
 */
export function validateUiPatternMap(
  map: UiPatternFamily[] = UI_PATTERN_MAP,
  deps: UiPatternMapDeps = realDeps,
): string[] {
  const errors: string[] = [];

  // 1. All fourteen required families are covered exactly once.
  const families = map.map((f) => f.family);
  for (const required of REQUIRED_FAMILIES) {
    const count = families.filter((f) => f === required).length;
    if (count === 0) errors.push(`missing required family: ${required}`);
    else if (count > 1) errors.push(`duplicate family: ${required}`);
  }
  for (const f of families) {
    if (!(REQUIRED_FAMILIES as readonly string[]).includes(f)) {
      errors.push(`unknown family (not in REQUIRED_FAMILIES): ${f}`);
    }
  }

  // 2. Build the defined-token set and per-stylesheet class corpus.
  const definedTokens = new Set<string>();
  for (const src of TOKEN_SOURCES) {
    let css = "";
    try {
      css = deps.readFile(src);
    } catch {
      errors.push(`cannot read token source: ${src}`);
      continue;
    }
    for (const m of css.matchAll(/(--[\w-]+)\s*:/g)) definedTokens.add(m[1]);
  }
  let allCss = "";
  for (const src of deps.stylesheets()) {
    allCss += "\n" + deps.readFile(src);
  }

  // 3. Each pattern's bindings must exist, and unmatched/exception rows must
  //    name a follow-up task.
  for (const family of map) {
    for (const p of family.patterns) {
      const where = `${family.family} › ${p.pattern}`;

      if (p.unmatched && !p.followUpTaskId) {
        errors.push(`${where}: unmatched pattern must name a followUpTaskId`);
      }
      if (p.kind === "approved-exception" && !p.followUpTaskId) {
        errors.push(
          `${where}: approved-exception must name a followUpTaskId (owning task)`,
        );
      }

      // A non-unmatched pattern must actually bind to something.
      const hasBinding =
        (p.tokens?.length ?? 0) +
          (p.primitives?.length ?? 0) +
          (p.classes?.length ?? 0) >
        0;
      if (!p.unmatched && !hasBinding) {
        errors.push(`${where}: no canonical binding (token/primitive/class)`);
      }

      for (const t of p.tokens ?? []) {
        const bare = bareToken(t);
        if (!definedTokens.has(bare)) {
          errors.push(`${where}: token ${bare} is not defined in token sources`);
        }
      }
      for (const file of p.primitives ?? []) {
        if (!deps.fileExists(file)) {
          errors.push(`${where}: primitive file does not exist: ${file}`);
        }
      }
      for (const cls of p.classes ?? []) {
        if (!allCss.includes(`.${cls}`)) {
          errors.push(`${where}: class .${cls} is not declared in any stylesheet`);
        }
      }
    }
  }

  return errors;
}

/** Convenience: the patterns explicitly flagged as needing follow-up work. */
export function unmatchedPatterns(
  map: UiPatternFamily[] = UI_PATTERN_MAP,
): Array<{ family: string; pattern: string; followUpTaskId?: string }> {
  const out: Array<{ family: string; pattern: string; followUpTaskId?: string }> =
    [];
  for (const family of map) {
    for (const p of family.patterns) {
      if (p.unmatched) {
        out.push({
          family: family.family,
          pattern: p.pattern,
          followUpTaskId: p.followUpTaskId,
        });
      }
    }
  }
  return out;
}
