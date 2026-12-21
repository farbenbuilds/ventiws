import { spawn } from "node:child_process";
import { join } from "node:path";
import { WebSocket } from "ventiws";
import type { ChildProcess } from "node:child_process";
import type { RawData } from "ventiws";

const root = join(import.meta.dirname, "..");

export type ServerHandle = {
  port: number;
  stop: () => Promise<void>;
};

export type StartOptions = {
  executable?: string;
  args?: string[];
  startupTimeoutMs?: number;
  onSpawn?: (child: ChildProcess) => void;
};

function toBuffer(data: RawData): Buffer {
  if (Array.isArray(data)) return Buffer.concat(data);

  if (data instanceof ArrayBuffer) return Buffer.from(data);

  return data;
}

export function startServer(options: StartOptions = {}): Promise<ServerHandle> {
  const executable = options.executable ?? process.execPath;
  const args = options.args ?? ["index.ts"];
  const startupTimeoutMs = options.startupTimeoutMs ?? 3000;

  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: root,
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    });

    options.onSpawn?.(child);

    let output = "";
    let settled = false;

    const settle = () => {
      if (settled) return false;

      settled = true;
      clearTimeout(timer);

      return true;
    };

    const rejectStartup = (error: Error) => {
      if (!settle()) return;

      if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) {
        reject(error);

        return;
      }

      child.once("exit", () => reject(error));
      child.kill("SIGKILL");
    };

    const timer = setTimeout(() => {
      rejectStartup(new Error(`server did not start within ${startupTimeoutMs}ms: ${output}`));
    }, startupTimeoutMs);

    const stop = () =>
      new Promise<void>((resolveStop) => {
        if (child.exitCode !== null || child.signalCode !== null) {
          resolveStop();

          return;
        }

        child.once("exit", () => resolveStop());
        child.kill("SIGTERM");
      });

    const read = (chunk: Buffer) => {
      output += chunk.toString();

      if (settled) return;

      const match = /listening on http:\/\/localhost:(\d+)/.exec(output);

      if (match === null) return;

      if (!settle()) return;

      resolve({ port: Number(match[1]), stop });
    };

    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("error", rejectStartup);
    child.on("exit", (code) => {
      rejectStartup(new Error(`server exited before listening (${code}): ${output}`));
    });
  });
}

export async function exchange(
  port: number,
  payload: string | Uint8Array,
): Promise<{ data: Buffer; isBinary: boolean }> {
  const client = new WebSocket(`ws://127.0.0.1:${port}/ws`);

  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("echo timed out")), 3000);

      client.on("open", () => client.send(payload));
      client.on("message", (data, isBinary) => {
        clearTimeout(timer);
        resolve({ data: toBuffer(data), isBinary });
      });
      client.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  } finally {
    client.close();
  }
}
