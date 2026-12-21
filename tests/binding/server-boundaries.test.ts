import { WebSocket as WsClient } from "ws";
import { expect, test } from "vitest";
import { engineLimits } from "../../src/binding/server";
import { pumpSocket, sendSocket } from "../../src/binding/socket";
import { TEST_TIMEOUT_MS } from "./codec-net";
import { responseFor } from "./engine-wire";
import { connectedSocket, start, startAndWait } from "./support";

const REQUEST_HEAD = [
  "GET / HTTP/1.1",
  "Host: 127.0.0.1",
  "Upgrade: websocket",
  "Connection: Upgrade",
  "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
  "Sec-WebSocket-Version: 13",
  "",
  "",
].join("\r\n");

test(
  "an inbound message exactly at maxMessageBytes is delivered",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { server, port } = await startAndWait({
      host: "127.0.0.1",
      port: 0,
      maxMessageBytes: 1_024,
      maxFrameBytes: 1_024,
    });

    const client = new WsClient(`ws://127.0.0.1:${port}/`);

    try {
      const message = server.waitFor("connectionMessage");

      await new Promise<void>((resolve, reject) => {
        client.once("open", resolve);
        client.once("error", reject);
      });
      client.send(Buffer.alloc(1_024, 0x61));
      expect((await message).code).toBe(1_024);
    } finally {
      client.terminate();
      await server.dispose();
    }
  },
);

test(
  "an outbound message exactly at maxMessageBytes reaches the peer",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { server, connection, socket } = await connectedSocket();
    const size = engineLimits().messageBytes;

    socket.binaryType = "arraybuffer";

    try {
      const received = new Promise<number>((resolve, reject) => {
        socket.addEventListener(
          "message",
          (event) => {
            // SAFETY: binaryType is "arraybuffer", so message data is an ArrayBuffer.
            resolve((event.data as ArrayBuffer).byteLength);
          },
          { once: true },
        );
        socket.addEventListener("error", () => reject(new Error("client error")), { once: true });
      });

      expect(sendSocket(server.handle, connection, new Uint8Array(size), true)).toBe("ok");
      expect(pumpSocket(server.handle, connection)).toBe("ok");
      expect(await received).toBe(size);
    } finally {
      socket.close();
      await server.dispose();
    }
  },
);

test(
  "closing a server immediately after accept does not hang",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const server = start({ host: "127.0.0.1", port: 0 });

    try {
      const listening = await server.waitFor("listening");
      const socket = new WebSocket(`ws://127.0.0.1:${listening.code}/`);

      const closed = new Promise<void>((resolve) => {
        socket.addEventListener("close", () => resolve());
        socket.addEventListener("error", () => resolve());
      });

      await server.dispose();
      socket.close();
      await closed;
    } finally {
      await server.dispose();
    }
  },
);

test(
  "an invalid upgrade receives an HTTP error instead of a reset",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { server, port } = await startAndWait({ host: "127.0.0.1", port: 0 });

    try {
      const badVersion = REQUEST_HEAD.replace(
        "Sec-WebSocket-Version: 13",
        "Sec-WebSocket-Version: 12",
      );

      const versionReply = await responseFor(port, badVersion);

      expect(versionReply).toMatch(/^HTTP\/1\.1 426/);
      expect(versionReply).toMatch(/Sec-WebSocket-Version: 13/i);

      const missingPath = REQUEST_HEAD.replace("GET / HTTP/1.1", "GET /missing HTTP/1.1");

      expect(await responseFor(port, missingPath)).toMatch(/^HTTP\/1\.1 404/);
    } finally {
      await server.dispose();
    }
  },
);
