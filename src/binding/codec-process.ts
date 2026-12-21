// The fused feed path: fold bytes and copy the first event in one crossing, with a second
// call only when a message assembled across reads outgrows the buffer the read could bound.

import type { NativeCodecInto } from "./native";
import { nativeError } from "./errors";
import { loadAddon } from "./load";

/// A scalar event packs kind, close code, and length into a JavaScript-safe integer; values
/// at or above `EVENT_BASE` are events, `EVENT_MORE` marks another queued event.
export const CODEC_EVENT_BASE = 2 ** 51;
export const CODEC_EVENT_MORE = 2 ** 52;
export const CODEC_LENGTH_SPACE = 2 ** 32;

/// Null folds with no event, positive is the needed size, negative is a refusal, and a
/// tuple is `[kindCode, length, ends?, more]`.
export function processCodecInto(
  handle: bigint,
  bytes: Uint8Array,
  wantEnds: boolean,
  out: Uint8Array,
): number | NativeCodecInto | null {
  const addon = loadAddon();

  try {
    return addon.codecProcessInto(handle, bytes, wantEnds ? 1 : 0, out);
  } catch (error) {
    throw nativeError(error instanceof Error ? error : String(error));
  }
}

/// Copies the selected event into `out` after `processCodecInto` reported it too small.
export function materializeCodec(
  handle: bigint,
  wantEnds: boolean,
  out: Uint8Array,
): number | NativeCodecInto | null {
  const addon = loadAddon();

  try {
    return addon.codecMaterialize(handle, wantEnds ? 1 : 0, out);
  } catch (error) {
    throw nativeError(error instanceof Error ? error : String(error));
  }
}
