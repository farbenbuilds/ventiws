// The fused feed boundary packs a scalar event in one crossing, copies into the caller's
// buffer, and reports whether more events wait; the scalar encoding must stay exact.

import { expect, test } from "vitest";
import {
  CODEC_EVENT_BASE,
  CODEC_EVENT_MORE,
  CODEC_KINDS,
  CODEC_LENGTH_SPACE,
  destroyCodec,
  materializeCodec,
  nextCodecEvent,
  processCodecInto,
} from "../../src/binding/codec";
import type { NativeCodecInto } from "../../src/binding/native";
import { clientFrames, serverCodec } from "./codec-support";

const BINARY = CODEC_KINDS.indexOf("binary");

type ScalarEvent = {
  readonly kindCode: number;
  readonly length: number;
  readonly more: boolean;
};

function scalarOf(value: number | NativeCodecInto | null): number {
  expect(Number.isFinite(value)).toBe(true);

  // SAFETY: Number.isFinite proved the fused result is a scalar number, not a tuple or null.
  return value as number;
}

function unscale(value: number): ScalarEvent {
  const more = value >= CODEC_EVENT_MORE;
  const packed = value - CODEC_EVENT_BASE - (more ? CODEC_EVENT_MORE : 0);
  const kindCode = Math.floor(packed / CODEC_LENGTH_SPACE);

  return { kindCode, length: packed - kindCode * CODEC_LENGTH_SPACE, more };
}

test("a fused feed returns a scalar event and reuses the input buffer as output", () => {
  const handle = serverCodec();
  const payload = Buffer.from([1, 2, 3, 4]);
  const frame = clientFrames([{ opcode: 0x2, payload }]);

  try {
    const processed = processCodecInto(handle, frame, false, frame);

    expect(processed).toBeGreaterThanOrEqual(CODEC_EVENT_BASE);
    const event = unscale(scalarOf(processed));

    expect(event.kindCode).toBe(BINARY << 16);
    expect(event.length).toBe(payload.length);
    expect(event.more).toBe(false);
    expect(frame.subarray(0, payload.length)).toEqual(payload);
  } finally {
    destroyCodec(handle);
  }
});

test("a fused feed reports the needed size and materialize finishes the event", () => {
  const handle = serverCodec();
  const payload = Buffer.from("12345678");
  const frame = clientFrames([{ opcode: 0x2, payload }]);

  try {
    const needed = processCodecInto(handle, frame, false, Buffer.alloc(2));
    const size = scalarOf(needed);
    const out = Buffer.alloc(size);
    const materialized = materializeCodec(handle, false, out);

    expect(needed).toBe(payload.length);
    expect(materialized).toBeGreaterThanOrEqual(CODEC_EVENT_BASE);
    expect(out).toEqual(payload);
  } finally {
    destroyCodec(handle);
  }
});

test("the scalar event marks another queued control event", () => {
  const handle = serverCodec();
  const first = Buffer.from("one");
  const second = Buffer.from("two");

  const frames = clientFrames([
    { opcode: 0x9, payload: first },
    { opcode: 0x9, payload: second },
  ]);

  try {
    const processed = processCodecInto(handle, frames, false, frames);
    const event = unscale(scalarOf(processed));

    expect(event.more).toBe(true);
    expect(event.length).toBe(first.length);
    const next = nextCodecEvent(handle, false);

    expect(next?.[0]).toBe(CODEC_KINDS.indexOf("ping") << 16);
    expect(next?.[1]).toEqual(second);
  } finally {
    destroyCodec(handle);
  }
});

test("the fragments tuple carries its own more flag", () => {
  const handle = serverCodec();
  const payload = Buffer.from("fragmented");
  const frames = clientFrames([{ opcode: 0x2, payload }]);

  try {
    const out = Buffer.alloc(frames.length);
    const processed = processCodecInto(handle, frames, true, out);

    expect(Array.isArray(processed)).toBe(true);
    // SAFETY: the fragments request returns a tuple once the first event materializes.
    const tuple = processed as NativeCodecInto;

    expect(tuple[0]).toBe(BINARY << 16);
    expect(tuple[1]).toBe(payload.length);
    expect(tuple[2]).toBeNull();
    expect(tuple[3]).toBe(false);
    expect(out.subarray(0, payload.length)).toEqual(payload);
  } finally {
    destroyCodec(handle);
  }
});
