import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // A publisher that stalls must fail with a recorded error, and every
    // request must identify the site without a personal address.
    files: [
      "src/lib/{bills,conditions,constitute,factbook}/**/*.ts",
      "scripts/{ingest,sync}-*.ts",
    ],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message:
            "Call publishers through fetchPublisher (src/lib/net/publisher-fetch.ts), which sets a deadline and the site's User-Agent.",
        },
      ],
    },
  },
  // Without a locale these use the machine's own: the server and the reader's
  // browser then disagree and hydration fails ("1,548" against "1.548").
  {
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]:matches([arguments.length=0], [arguments.0.type='Identifier'][arguments.0.name='undefined'])",
          message:
            "Use formatPublicNumber or formatPublicDate from @/lib/i18n/presentation.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".vercel/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Local agent worktrees contain their own source and generated `.next`
    // trees; lint each worktree from its own root, never as nested input.
    ".claude/worktrees/**",
    "**/.venv/**",
    "output/**",
    "local/**",
    "mockups/**",
    ".firecrawl/**",
    ".playwright-cli/**",
    "test-results/**",
    "coverage/**",
    // Third-party map worker, copied from maplibre-gl by
    // scripts/sync-maplibre-worker.mjs. It is not owned source.
    "public/vendor/**",
  ]),
]);

export default eslintConfig;
