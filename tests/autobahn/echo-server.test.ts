// Focused smoke coverage for the public echo target: text stays text, binary stays
// binary, and the server offers permessage-deflate.

import type { RawData } from "ws";
import { expect, test } from "vitest";
import { WebSocket, WebSocketServer } from "../../src/index";
import { TEST_TIMEOUT_MS } from "../binding/support";
import { boundPort } from "../compat/address-support";

type Echoed = { readonly data: Buffer; readonly isBinary: boolean };

function toBuffer(data: RawData): Buffer {
  if (Array.isArray(data)) return Buffer.concat(data);

  return Buffer.isBuffer(data) ? data : Buffer.from(data);
}

function nextMessage(socket: WebSocket): Promise<Echoed> {
  return new Promise((resolve) =>
    socket.once("message", (data, isBinary) => resolve({ data: toBuffer(data), isBinary })),
  );
}

test(
  "the echo target preserves the opcode and negotiates permessage-deflate",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const server = new WebSocketServer({ port: 0, perMessageDeflate: true });
    server.on("connection", (socket) => {
      socket.on("error", () => undefined);
      socket.on("message", (data, isBinary) => socket.send(data, { binary: isBinary }));
    });

    const client = new WebSocket(`ws://127.0.0.1:${boundPort(server.address())}/`, {
      perMessageDeflate: true,
    });

    client.on("error", () => undefined);

    try {
      await new Promise<void>((resolve) => client.once("open", () => resolve()));

      const text = nextMessage(client);
      client.send("hello");
      expect(await text).toEqual({ data: Buffer.from("hello"), isBinary: false });

      const binary = nextMessage(client);
      client.send(Buffer.from([0x00, 0xff, 0x10]));
      expect(await binary).toEqual({ data: Buffer.from([0x00, 0xff, 0x10]), isBinary: true });

      expect(client.extensions).toContain("permessage-deflate");
    } finally {
      client.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  },
);
