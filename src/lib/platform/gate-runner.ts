import { spawn } from "node:child_process";

export type GateResult = {
  gate: string;
  ok: boolean;
  /** Why the gate failed, or null when it passed. */
  failure: string | null;
  durationMs: number;
  /** Everything the gate printed, stdout and stderr in arrival order. */
  output: string;
};

export type GateCommand = { command: string; args: readonly string[] };

export type RunGatesOptions = {
  concurrency: number;
  /** Turns a gate into the process to start. */
  toCommand: (gate: string) => GateCommand;
  /** Called once per gate, as soon as it finishes. */
  onResult?: (result: GateResult) => void;
  /** Called while nothing has finished for a while, with the gates still running. */
  onWaiting?: (running: readonly string[]) => void;
  waitingIntervalMs?: number;
};

function runGate(gate: string, { command, args }: GateCommand): Promise<GateResult> {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const chunks: Buffer[] = [];
    const finish = (failure: string | null) =>
      resolve({
        gate,
        ok: failure === null,
        failure,
        durationMs: performance.now() - startedAt,
        output: Buffer.concat(chunks).toString("utf8"),
      });

    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.on("error", (error) => finish(`could not start: ${error.message}`));
    child.on("close", (code, signal) => {
      if (code === 0) finish(null);
      else finish(signal ? `killed by ${signal}` : `exit code ${code}`);
    });
  });
}

/**
 * Runs every gate, at most `concurrency` at a time. A failure never stops the
 * others: the result list always has one entry per gate, in the given order.
 */
export async function runGates(
  gates: readonly string[],
  options: RunGatesOptions,
): Promise<GateResult[]> {
  const { concurrency, toCommand, onResult, onWaiting, waitingIntervalMs = 30_000 } = options;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(`concurrency must be a positive integer, got ${concurrency}`);
  }

  const results = new Array<GateResult>(gates.length);
  let next = 0;

  // Output is held back until a gate ends, so say which ones are still going.
  const announce = () =>
    onWaiting?.(gates.slice(0, next).filter((_, index) => !results[index]));
  let waiting = setInterval(announce, waitingIntervalMs);

  async function worker(): Promise<void> {
    while (next < gates.length) {
      const index = next;
      next += 1;
      const result = await runGate(gates[index], toCommand(gates[index]));
      results[index] = result;
      onResult?.(result);
      clearInterval(waiting);
      waiting = setInterval(announce, waitingIntervalMs);
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, gates.length) }, worker));
  } finally {
    clearInterval(waiting);
  }
  return results;
}
