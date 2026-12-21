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

test("the default fragment bound still closes 1008", { timeout: TEST_TIMEOUT_MS }, async () => {
  const server = new WebSocketServer({ port: 0, perMessageDeflate: true });
  const accepted = new Promise<WebSocket>((resolve) => server.once("connection", resolve));

  const client = new WebSocket(`ws://127.0.0.1:${boundPort(server.address())}/`, {
    perMessageDeflate: true,
  });

  client.on("error", () => undefined);

  try {
    await new Promise<void>((resolve) => client.once("open", () => resolve()));
    const socket = await accepted;
    socket.on("error", () => undefined);
    const closed = new Promise<number>((resolve) => socket.on("close", resolve));

    for (let piece = 0; piece <= 16_384; piece += 1) {
      client.send("x", { fin: piece === 16_384 });
    }

    expect(await closed).toBe(1008);
  } finally {
    client.terminate();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test(
  "the opt-in fragment ceiling echoes the 4 MiB / 64 Autobahn case",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const server = new WebSocketServer({
      port: 0,
      perMessageDeflate: true,
      maxFragments: 65_537,
    });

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

      const echo = nextMessage(client);
      const piece = Buffer.alloc(64, 0x61);

      for (let sent = 0; sent < 65_536; sent += 1) {
        client.send(piece, { fin: false, binary: false });
      }

      client.send(Buffer.alloc(0), { fin: true, binary: false });

      const { data, isBinary } = await echo;
      expect(isBinary).toBe(false);
      expect(data.equals(Buffer.alloc(4 * 1024 * 1024, 0x61))).toBe(true);
    } finally {
      client.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  },
);
