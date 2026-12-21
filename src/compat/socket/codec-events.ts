import {
  codecFragmentEnds,
  nextCodecEvent,
  selectCodecEvent,
  selectedCodecEvent,
  takeCodecEvent,
} from "../../binding/codec";
import type { SocketState } from "../../types/socket";
import { CLOSED } from "../ready-state";
import { codecOf } from "./codec-handle";
import { dispatch, dispatchKindCode, isDeferrable } from "./codec-dispatch";
import { isDeliveryPaused, pauseUntilNextTick, type Resume } from "./codec-deferral";

/// Delivers every queued event, control frames first. The synchronous path takes the event
/// a fused feed already produced and asks the codec only when it reports more waiting.
export function deliver(
  state: SocketState,
  resume: Resume,
  kindCode = -1,
  payload: Buffer | null = null,
  ends: readonly number[] | null = null,
  more = false,
): void {
  drain(state, false, resume, kindCode, payload, ends, more);
}

/// Delivers the event a pause was waiting for, then goes back to the policy. The policy is
/// not re-applied to that event: it has had its decision, so re-applying defers it for
/// ever. One event per tick is what `ws` delivers. `resume` is the caller's own drain
/// rather than a no-op, because the pause taken by the *next* event is what must come back
/// for the queue.
export function drainReleased(state: SocketState, resume: Resume): void {
  drain(state, true, resume, -1, null, null, false);
}

function drain(
  state: SocketState,
  released: boolean,
  resume: Resume,
  firstKind: number,
  firstPayload: Buffer | null,
  firstEnds: readonly number[] | null,
  firstMore: boolean,
): void {
  const handle = codecOf(state);

  if (handle === null) return;

  if (isDeliveryPaused(state)) return;

  if (state.allowSynchronousEvents === false) {
    drainDeferred(state, handle, released, resume);

    return;
  }

  if (firstPayload !== null) {
    dispatchKindCode(state, handle, firstKind, firstPayload, firstEnds);

    if (state.readyState === CLOSED || !firstMore) return;
  }

  for (;;) {
    const next = nextCodecEvent(handle, state.binaryType === "fragments");

    if (next === null) return;
    dispatchKindCode(state, handle, next[0], next[1], next[2] ?? null);

    if (state.readyState === CLOSED) return;
  }
}

/// `allowSynchronousEvents: false` moves the application's turn to observe a message to a
/// later tick, and stops the drain so the frames behind it are not read until then. The
/// automatic pong is not deferred with it: RFC 6455 section 5.5.2 gives that a deadline
/// and the option does not. Decided *before* the event is taken, because taking retires
/// the slot and deferring after would discard the message the pause is waiting for.
function drainDeferred(
  state: SocketState,
  handle: bigint,
  released: boolean,
  resume: Resume,
): void {
  let honoured = released;

  while (selectCodecEvent(handle)) {
    const event = selectedCodecEvent(handle);

    if (!honoured && isDeferrable(event)) {
      pauseUntilNextTick(state, resume);

      return;
    }

    honoured = false;
    // Read inside the select/take window: the only one where the reassembly buffer is
    // still this message, so fragments are readable here or not at all. Only a socket
    // that asked for `fragments` pays for the read, as on the synchronous path.
    const ends = state.binaryType === "fragments" ? codecFragmentEnds(handle) : null;
    takeCodecEvent(handle);

    if (event === null) continue;
    dispatch(state, handle, event.kind, event.code, event.payload, ends);

    if (state.readyState === CLOSED) return;
  }
}
