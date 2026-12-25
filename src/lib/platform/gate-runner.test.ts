import assert from "node:assert/strict";
import test from "node:test";

import { runGates, type GateCommand } from "./gate-runner";

/** Gates in these tests are snippets of JavaScript run by a child Node process. */
const node = (source: string): GateCommand => ({
  command: process.execPath,
  args: ["-e", source],
});

test("every gate runs and is reported in order, even after a failure", async () => {
  const results = await runGates(
    ["process.exit(3)", "console.log('fine')", "console.error('bad'); process.exit(1)"],
    { concurrency: 1, toCommand: node },
  );
  assert.deepEqual(
    results.map(({ ok, failure, output }) => ({ ok, failure, output })),
    [
      { ok: false, failure: "exit code 3", output: "" },
      { ok: true, failure: null, output: "fine\n" },
      { ok: false, failure: "exit code 1", output: "bad\n" },
    ],
  );
});

test("a killed gate and a gate that cannot start are failures", async () => {
  const [killed] = await runGates(["process.kill(process.pid, 'SIGKILL')"], {
    concurrency: 1,
    toCommand: node,
  });
  assert.equal(killed.ok, false);
  assert.equal(killed.failure, "killed by SIGKILL");

  const [missing] = await runGates(["x"], {
    concurrency: 1,
    toCommand: () => ({ command: "civica-no-such-command", args: [] }),
  });
  assert.equal(missing.ok, false);
  assert.match(missing.failure ?? "", /^could not start:/);
});

test("no more than the allowed number of gates run at once", async () => {
  let started = 0;
  let finished = 0;
  let peak = 0;
  const results = await runGates(Array(7).fill("setTimeout(() => {}, 40)"), {
    concurrency: 3,
    toCommand: (gate) => {
      started += 1;
      peak = Math.max(peak, started - finished);
      return node(gate);
    },
    onResult: () => {
      finished += 1;
    },
  });
  assert.equal(results.length, 7);
  assert.equal(peak, 3);
});

test("a long silence names the gates that are still running", async () => {
  const waiting: string[][] = [];
  const slow = "setTimeout(() => {}, 1000)";
  await runGates(["process.exit(0)", slow], {
    concurrency: 2,
    toCommand: node,
    waitingIntervalMs: 100,
    onWaiting: (running) => waiting.push([...running]),
  });
  assert.deepEqual(waiting.at(-1), [slow]);
});

test("an invalid concurrency is refused instead of running nothing", async () => {
  for (const concurrency of [0, -1, Number.NaN, 1.5]) {
    await assert.rejects(runGates(["x"], { concurrency, toCommand: node }), RangeError);
  }
});
