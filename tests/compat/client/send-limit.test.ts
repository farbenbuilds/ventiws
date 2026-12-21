// A small unmasked client send takes the direct path and must still enforce maxPayload.

import { expect, test } from "vitest";
import { OPEN } from "../../../src/compat/ready-state";
import { TEST_TIMEOUT_MS } from "../../binding/support";
import { openWithPeer } from "./client-support";

test(
  "a small unmasked client send above maxPayload is refused",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    const { socket, harness } = await openWithPeer(() => undefined, undefined, undefined, {
      maxPayload: 8,
    });

    try {
      const failure = await new Promise<Error | undefined>((resolve) => {
        socket.send(Buffer.alloc(16), { mask: false }, (error) => resolve(error));
      });

      expect(failure).toMatchObject({ code: "ERR_MAX_PAYLOAD" });
      expect(failure?.message).toContain("payload-too-large");
      expect(socket.bufferedAmount).toBe(0);
      expect(socket.readyState).toBe(OPEN);
    } finally {
      socket.terminate();
      await harness.close();
    }
  },
);
