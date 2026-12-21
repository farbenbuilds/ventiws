import assert from "node:assert/strict";
import test from "node:test";
import { echoMessage } from "../echo.ts";
import { exchange, startServer } from "./harness.ts";
import type { ChildProcess } from "node:child_process";

test("echoes a text frame over /ws", { timeout: 10000 }, async () => {
  const server = await startServer();

  try {
    const { data, isBinary } = await exchange(server.port, "hello from Hono");

    assert.equal(isBinary, false);
    assert.equal(data.toString(), "hello from Hono");
  } finally {
    await server.stop();
  }
});

test("echoes a binary frame over /ws", { timeout: 10000 }, async () => {
  const server = await startServer();
  const payload = Uint8Array.from([0, 1, 2, 254, 255]);

  try {
    const { data, isBinary } = await exchange(server.port, payload);

    assert.equal(isBinary, true);
    assert.deepEqual([...data], [...payload]);
  } finally {
    await server.stop();
  }
});

test("rejects a failed spawn promptly", { timeout: 1500 }, async () => {
  await assert.rejects(startServer({ executable: "ventiws-missing-executable" }), /ENOENT/);
});

test("times out and kills a child stalled before listening", { timeout: 5000 }, async () => {
  let child: ChildProcess | undefined;

  await assert.rejects(
    startServer({
      args: ["-e", "setInterval(() => {}, 1000)"],
      startupTimeoutMs: 150,
      onSpawn: (spawned) => {
        child = spawned;
      },
    }),
    /did not start within 150ms/,
  );

  assert.notEqual(child?.exitCode ?? child?.signalCode ?? null, null);
});

test("helper pass-through: Node Buffer", () => {
  const payload = Buffer.from([0, 1, 2, 254, 255]);
  const sent: Array<string | ArrayBuffer> = [];

  echoMessage({ data: payload }, { send: (source) => sent.push(source) });

  assert.equal(sent.length, 1);
  assert.equal(sent[0], payload);
});
