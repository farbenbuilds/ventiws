import { expect, test } from "vitest";
import { packConnectionHandle } from "../../src/binding/handle";
import { closeSocket } from "../../src/binding/socket";
import { clientFrames } from "./codec-support";
import { TEST_TIMEOUT_MS } from "./codec-net";
import { maskedFrame, nextFrame, rawClient } from "./engine-wire";
import { startAndWait, type ServerFixture } from "./support";

async function closeCodeFor(
  server: ServerFixture,
  port: number,
  bytes: Buffer,
  extensions = "",
): Promise<number> {
  const socket = await rawClient(port, extensions);

  try {
    const reply = nextFrame(socket);
    socket.write(bytes);
    const frame = await reply;

    expect(frame.opcode).toBe(0x8);

    return frame.payload.length >= 2 ? frame.payload.readUInt16BE(0) : 0;
  } finally {
    socket.destroy();
    await server.dispose();
  }
}

test(
  "the engine route closes an unmasked frame with 1002",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { server, port } = await startAndWait({ host: "127.0.0.1", port: 0 });

    expect(await closeCodeFor(server, port, Buffer.from([0x81, 0x02, 0x68, 0x69]))).toBe(1002);
  },
);

test("the engine route closes invalid text with 1007", { timeout: TEST_TIMEOUT_MS }, async () => {
  const { server, port } = await startAndWait({ host: "127.0.0.1", port: 0 });
  const bytes = clientFrames([{ opcode: 0x1, payload: Buffer.from([0xc3, 0x28]) }]);

  expect(await closeCodeFor(server, port, bytes)).toBe(1007);
});

test(
  "the engine route closes undecodable compressed data with 1007",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { server, port } = await startAndWait({
      host: "127.0.0.1",
      port: 0,
      permessageDeflate: true,
    });

    const bytes = maskedFrame(0x2, Buffer.from([0xff, 0xff, 0xff]), true);

    const reply = await closeCodeFor(
      server,
      port,
      bytes,
      "permessage-deflate; client_max_window_bits",
    );

    expect(reply).toBe(1007);
  },
);

test(
  "a declared frame length past 2^53 closes with 1009",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { server, port } = await startAndWait({ host: "127.0.0.1", port: 0 });
    const frame = Buffer.from([0x82, 0xff, 0x00, 0x20, 0, 0, 0, 0, 0, 1, 0x37, 0xfa, 0x21, 0x3d]);

    expect(await closeCodeFor(server, port, frame)).toBe(1009);
  },
);

test(
  "an application close reaches the peer as a close frame",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { server, port } = await startAndWait({ host: "127.0.0.1", port: 0 });
    const socket = await rawClient(port);

    try {
      const open = await server.waitFor("connectionOpen");
      const reply = nextFrame(socket);
      const connection = packConnectionHandle(open.index, open.generation);

      expect(closeSocket(server.handle, connection, 1000, new TextEncoder().encode("bye"))).toBe(
        "ok",
      );
      const frame = await reply;

      expect(frame.opcode).toBe(0x8);
      expect(frame.payload.readUInt16BE(0)).toBe(1000);
      expect(frame.payload.subarray(2).toString()).toBe("bye");
    } finally {
      socket.destroy();
      await server.dispose();
    }
  },
);
