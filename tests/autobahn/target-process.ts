import { DEFAULT_TARGET_HOST, DEFAULT_TARGET_PORT, TARGET_ENTRY_PATH } from "./paths.ts";
import { decodeTargetReady } from "./target-runtime.ts";
import type { TargetReady } from "./target-runtime.ts";
import { forwardStderr, readLines } from "./child-process.ts";
import type { TargetChild } from "./child-process.ts";
import { releaseTarget, stopChild, trackTarget } from "./child-process.ts";
import { spawn } from "node:child_process";

export type TargetProcess = {
  readonly ready: TargetReady;
  stop(): Promise<void>;
};

const READY_TIMEOUT_MS = 30_000;

function targetEnvironment() {
  // The environment override keeps a local run from colliding with a port
  // another process already holds.
  return {
    port: process.env["AUTOBAHN_TARGET_PORT"] ?? String(DEFAULT_TARGET_PORT),
    host: process.env["AUTOBAHN_TARGET_HOST"] ?? DEFAULT_TARGET_HOST,
  };
}

function launch(): TargetChild {
  const { port, host } = targetEnvironment();

  return spawn(process.execPath, [TARGET_ENTRY_PATH], {
    env: { ...process.env, AUTOBAHN_TARGET_PORT: port, AUTOBAHN_TARGET_HOST: host },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function describeExit(code: number | null, signal: NodeJS.Signals | null, detail: string): string {
  const reason = `ventiws-target: exited before reporting a port (code=${String(code)} signal=${String(signal)})`;

  return detail === "" ? reason : `${reason}: ${detail}`;
}

/// Starts the target and resolves once it has reported its bound port. The
/// child is reaped on every path out of the runner, so a failed probe or
/// SIGINT leaves no engine thread behind.
export function startTarget(): Promise<TargetProcess> {
  const child = launch();
  trackTarget(child);
  const stderrLines = forwardStderr(child);

  return new Promise((resolve, reject) => {
    let settled = false;

    const fail = (error: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      releaseTarget(child);
      void stopChild(child);
      reject(error);
    };

    const timer = setTimeout(() => {
      fail(new Error(`ventiws-target: no ready record within ${READY_TIMEOUT_MS} ms`));
    }, READY_TIMEOUT_MS);

    child.once("error", fail);
    child.once("exit", (code, signal) => {
      fail(new Error(describeExit(code, signal, stderrLines.join("; "))));
    });
    readLines(child, (line) => {
      if (settled) return;
      const ready = decodeTargetReady(line);

      if (ready === null) {
        process.stderr.write(`ventiws-target: ${line}\n`);

        return;
      }

      settled = true;
      clearTimeout(timer);
      resolve({
        ready,
        stop: () => {
          releaseTarget(child);

          return stopChild(child);
        },
      });
    });
  });
}
