import type { Duplex } from "node:stream";
import type { SocketState } from "../../types/socket";
import { createError } from "../errors";
import { codecOf } from "./codec-handle";
import { isDeliveryPaused } from "./codec-deferral";
import { drainReleased } from "./codec-events";
import { consume, enqueue, failOnThrow } from "./codec-consumer";

/// Folds the transport's bytes into the socket's codec and delivers what comes out. `pending`
/// is what arrived with the upgrade response; per the ADR this moves bytes, never reads a frame.
export function driveInbound(state: SocketState, transport: Duplex, pending?: Buffer): void {
  // Fed first: a read can deliver the response and the first frame together, and the
  // listener would otherwise take the newer bytes first.
  if (pending !== undefined && pending.length > 0) ingest(state, pending);
  transport.on("data", (chunk: Buffer) => {
    ingest(state, chunk);
  });
}

/// Feeds one read; a deferred delivery holds earlier bytes, so queue this read behind them.
export function ingest(state: SocketState, chunk: Buffer): void {
  const handle = codecOf(state);

  if (handle === null) return;

  if (state.pendingInput.length > 0) {
    enqueue(state, chunk);

    return;
  }

  consume(state, handle, chunk, guardedResume);
}

/// Deferred resume guard, matching the synchronous read path.
function guardedResume(state: SocketState): void {
  try {
    resume(state);
  } catch (error) {
    failOnThrow(state, error instanceof Error ? error : createError("ERR_PROTOCOL", String(error)));
    throw error;
  }
}

/// Drains queued reads oldest first after a parse pause.
function resume(state: SocketState): void {
  drainReleased(state, guardedResume);
  const queued = state.pendingInput;
  const handle = codecOf(state);
  // Cleared before the next read is fed, so a chunk arriving from that read's own delivery
  // is consumed in order rather than queued behind the tail it is draining.
  state.pendingInput = [];

  if (handle === null) return;

  for (const [index, chunk] of queued.entries()) {
    if (codecOf(state) === null) return;
    consume(state, handle, chunk, guardedResume);

    if (!isDeliveryPaused(state)) continue;
    // Keep bytes in wire order: the unread tail goes before later queued reads.
    state.pendingInput = state.pendingInput.concat(queued.slice(index + 1));

    return;
  }
}
