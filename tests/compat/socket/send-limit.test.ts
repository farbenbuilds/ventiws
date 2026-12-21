// The direct unmasked framing path must still enforce the connection's maxPayload.

import { expect, test } from "vitest";
import { WebSocketServer } from "../../../src/index";
import { OPEN } from "../../../src/compat/ready-state";
import { TEST_TIMEOUT_MS } from "../../binding/support";
import { nextSocket, openClient, upgradeHarness } from "./codec-upgrade-support";

test(
  "a small server send above maxPayload is refused instead of framed directly",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const harness = await upgradeHarness(new WebSocketServer({ noServer: true, maxPayload: 8 }));
    const accepted = nextSocket(harness.server);
    const client = await openClient(harness.url);

    try {
      const socket = await accepted;

      const failure = await new Promise<Error | undefined>((resolve) => {
        socket.send(Buffer.alloc(16), (error) => resolve(error));
      });

      expect(failure).toMatchObject({ code: "ERR_MAX_PAYLOAD" });
      expect(failure?.message).toContain("payload-too-large");
      expect(socket.readyState).toBe(OPEN);
    } finally {
      client.terminate();
      await harness.close();
    }
  },
);
