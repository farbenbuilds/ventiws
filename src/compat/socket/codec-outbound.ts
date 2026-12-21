import { CODEC_KINDS, type CodecKindName } from "../../binding/codec";
import { writeCodecFrame, writeCodecHeader } from "../../binding/codec-encode";
import type { SocketState } from "../../types/socket";
import { isNumberValue } from "./argument-kind";
import { isWritable } from "./codec-handle";
import { writeUnmaskedFrame } from "./codec-unmasked";
import { encodeFailure, type FrameStatus } from "./frame-status";

/// What framing one frame did, in the vocabulary the send path already switches on.
export type { FrameStatus, FailureStatus } from "./frame-status";

export { frameError } from "./frame-status";

const KIND_ORDINALS: Readonly<Record<CodecKindName, number>> = {
  text: CODEC_KINDS.indexOf("text"),
  binary: CODEC_KINDS.indexOf("binary"),
  ping: CODEC_KINDS.indexOf("ping"),
  pong: CODEC_KINDS.indexOf("pong"),
  close: CODEC_KINDS.indexOf("close"),
  rejected: CODEC_KINDS.indexOf("rejected"),
  continuation: CODEC_KINDS.indexOf("continuation"),
};

/// The caller's own masking key, or empty for the engine to draw one. Reused rather than
/// allocated per frame, because `generateMask` runs before every masked frame.
///
/// A server never masks, so `isServer` answers before the callback is asked, as in `ws`;
/// a client's own `generateMask` is what decides its frames.
function maskFor(state: SocketState, mask: boolean): Uint8Array {
  if (state.isServer || !mask || state.generateMask === null) return NO_MASK;
  state.generateMask(state.maskScratch);

  return state.maskScratch;
}

const NO_MASK = new Uint8Array(0);

/// Frames one message and writes it. A server does not mask, so the role is decided by
/// the codec rather than the caller: a masked frame from a server is a protocol error a
/// peer may close on, and the only way not to send one is not to offer the choice.

// `fin` and `compress` are the caller's because a fragmented send is two calls and RSV1
// is a per-frame decision. RFC 7692 only allows RSV1 on the first frame of a data
// message, and a control frame or continuation asking for it is refused with 1002.
export function writeFrame(
  state: SocketState,
  kind: CodecKindName,
  payload: Buffer,
  fin = true,
  compress = false,
  mask = true,
): FrameStatus {
  const handle = state.codec;

  if (handle === null) return "closed";

  if (!isWritable(state)) return state.transport?.writableEnded === true ? "closed" : "closing";

  // Uncompressed unmasked frames are framed in JavaScript without a codec crossing;
  // masked and compressed frames stay on the fused native path.
  if (!compress && (state.isServer || !mask)) {
    const direct = writeUnmaskedFrame(state, kind, payload, fin);

    if (direct !== null) return direct;

    const ordinal = KIND_ORDINALS[kind];
    const out = Buffer.allocUnsafe(headerSize(payload.byteLength, false));
    const written = writeCodecHeader(handle, ordinal, fin, payload.byteLength, mask, NO_MASK, out);

    if (written < 0) return encodeFailure(-written);

    if (state.transport === null) return "closed";
    state.transport.cork();
    state.transport.write(out);
    state.transport.write(payload);
    state.transport.uncork();

    return "ok";
  }

  const framed = writeCodecFrame(
    handle,
    KIND_ORDINALS[kind],
    fin,
    payload,
    compress,
    mask,
    maskFor(state, mask),
  );

  if (isNumberValue(framed)) return encodeFailure(-framed);

  if (state.transport === null) return "closed";
  state.transport.write(framed);

  return "ok";
}

/// The physical header size for an uncompressed frame: two base octets, a 16-bit length
/// for 126 bytes and up, an eight-octet length for 64 KiB and up, and the masking key.
function headerSize(payloadLength: number, masked: boolean): number {
  const extended = payloadLength < 126 ? 0 : payloadLength < 65536 ? 2 : 8;

  return 2 + extended + (masked ? 4 : 0);
}
