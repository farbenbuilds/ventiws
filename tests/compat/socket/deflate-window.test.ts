// RFC 7692 windows below 15 bits: Tachyon emits stored blocks for 8..14, so a
// peer configured with a small window can inflate every message.

import { WebSocketServer as WsServer } from "ws";
import { expect, test } from "vitest";
import { WebSocket, WebSocketServer } from "../../../src/index";
import { TEST_TIMEOUT_MS } from "../../binding/support";
import { boundPort } from "../address-support";
import { COMPRESSIBLE } from "./deflate-support";
import { nextSocket, openClient, upgradeHarness } from "./codec-upgrade-support";

test(
  "a 9-bit server window is negotiated and compresses both ways with ws",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const harness = await upgradeHarness(
      new WebSocketServer({
        noServer: true,
        perMessageDeflate: { serverMaxWindowBits: 9 },
      }),
    );

    const accepted = nextSocket(harness.server);

    const client = await openClient(harness.url, {
      perMessageDeflate: { serverMaxWindowBits: 9 },
    });

    try {
      const socket = await accepted;
      expect(socket.extensions).toContain("server_max_window_bits=9");

      const fromClient = new Promise<string>((resolve) =>
        socket.once("message", (data) => resolve(data.toString())),
      );

      client.send(COMPRESSIBLE);
      expect(await fromClient).toBe(COMPRESSIBLE);

      const fromServer = new Promise<string>((resolve) =>
        client.once("message", (data) => resolve(data.toString())),
      );

      socket.send(COMPRESSIBLE);
      expect(await fromServer).toBe(COMPRESSIBLE);
    } finally {
      client.terminate();
      await harness.close();
    }
  },
);

test(
  "a 9-bit client window compresses from a ventiws client to a ws server",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const server = new WsServer({ port: 0, perMessageDeflate: true });
    await new Promise<void>((resolve) => server.once("listening", resolve));

    try {
      const received = new Promise<string>((resolve) => {
        server.once("connection", (peer) => {
          peer.once("message", (data) => resolve(data.toString()));
        });
      });

      const client = new WebSocket(`ws://127.0.0.1:${boundPort(server.address())}`, {
        perMessageDeflate: { clientMaxWindowBits: 9 },
      });

      await new Promise<void>((resolve, reject) => {
        client.once("open", resolve);
        client.once("error", reject);
      });
      expect(client.extensions).toContain("client_max_window_bits=9");
      client.send(COMPRESSIBLE);
      expect(await received).toBe(COMPRESSIBLE);
      client.terminate();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  },
);
