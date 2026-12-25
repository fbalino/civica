/**
 * Node test reporter for CI logs: prints each failure as it happens, then the
 * totals and the slowest files, and lists failures in the GitHub job summary.
 * Passing tests are counted, not printed.
 */
import { appendFileSync } from "node:fs";
import type { TestEvent } from "node:test/reporters";
import { relative } from "node:path";
import { inspect } from "node:util";

type Failure = { name: string; path: string };

function isParentOfFailure(error: unknown): boolean {
  return (error as { failureType?: string } | undefined)?.failureType === "subtestsFailed";
}

export default async function* unitTestReporter(
  source: AsyncIterable<TestEvent>,
): AsyncGenerator<string> {
  const failures: Failure[] = [];
  const durationByFile = new Map<string, number>();
  let passed = 0;
  let skipped = 0;

  for await (const event of source) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue;
    const { name, nesting, file, details, skip } = event.data;
    const path = file ? relative(process.cwd(), file) : "unknown file";
    if (nesting === 0) {
      durationByFile.set(path, (durationByFile.get(path) ?? 0) + details.duration_ms);
    }

    if (event.type === "test:pass") {
      if (skip) skipped += 1;
      else passed += 1;
    } else if (!isParentOfFailure(event.data.details.error)) {
      // The runner's own line number ignores source maps; the stack is right.
      const { cause } = event.data.details.error;
      failures.push({ name, path });
      yield `\nFAIL ${name}\n  ${path}\n${inspect(cause ?? event.data.details.error)}\n`;
    }
  }

  const slowest = [...durationByFile].sort(([, a], [, b]) => b - a).slice(0, 10);
  yield `\nSlowest files:\n${slowest
    .map(([path, duration]) => `  ${(duration / 1000).toFixed(1)}s ${path}`)
    .join("\n")}\n`;
  yield `\n${passed} passed, ${failures.length} failed, ${skipped} skipped in ${durationByFile.size} files.\n`;

  if (passed + failures.length + skipped === 0) {
    yield "FAIL no test ran.\n";
    process.exitCode = 1;
  }
  for (const { name, path } of failures) yield `  FAIL ${name} (${path})\n`;

  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary && failures.length > 0) {
    const rows = failures.map(({ name, path }) => `- ${name} (\`${path}\`)`);
    appendFileSync(summary, `### ${failures.length} failed unit tests\n\n${rows.join("\n")}\n`);
  }
}
