/// Direct framing for uncompressed unmasked frames. A server echo never needs the native
/// cross-boundary call just to write a header; masked or compressed frames still do.

import type { CodecKindName } from "../../binding/codec";
import type { SocketState } from "../../types/socket";
import type { FrameStatus } from "./frame-status";

/// RFC 6455 section 5.2 wire opcodes; `CODEC_KINDS` ordinals are the ABI, not the wire.
const WIRE_OPCODES: Readonly<Record<CodecKindName, number>> = {
  continuation: 0,
  text: 1,
  binary: 2,
  close: 8,
  ping: 9,
  pong: 10,
  rejected: 0,
};

/// The common echo sizes stay in one write without paying a large copy; above this the
/// header and payload go out as a writev pair.
const COMBINED_LIMIT = 1024;

export function writeUnmaskedFrame(
  state: SocketState,
  kind: CodecKindName,
  payload: Buffer,
  fin: boolean,
): FrameStatus | null {
  if (kind === "rejected") return null;

  const length = payload.byteLength;
  const opcode = WIRE_OPCODES[kind];

  if (opcode >= 8 && (!fin || length > 125)) return null;

  if (state.maxPayload > 0 && length > state.maxPayload) return null;

  if (length < 126) return writeCombined(state, opcode, fin, payload, length, 0);

  if (length <= COMBINED_LIMIT) return writeCombined(state, opcode, fin, payload, length, 2);

  if (length > 0xffff) return null;

  return writeSplit(state, opcode, fin, payload, length);
}

function writeCombined(
  state: SocketState,
  opcode: number,
  fin: boolean,
  payload: Buffer,
  length: number,
  extended: number,
): FrameStatus | null {
  const header = 2 + extended;
  const frame = Buffer.allocUnsafe(header + length);
  frame[0] = (fin ? 0x80 : 0) | opcode;
  frame[1] = extended === 0 ? length : 126;

  if (extended === 2) {
    frame[2] = length >>> 8;
    frame[3] = length & 0xff;
  }

  frame.set(payload, header);

  if (state.transport === null) return "closed";
  state.transport.write(frame);

  return "ok";
}

function writeSplit(
  state: SocketState,
  opcode: number,
  fin: boolean,
  payload: Buffer,
  length: number,
): FrameStatus | null {
  const header = Buffer.allocUnsafe(4);
  header[0] = (fin ? 0x80 : 0) | opcode;
  header[1] = 126;
  header[2] = length >>> 8;
  header[3] = length & 0xff;

  if (state.transport === null) return "closed";
  state.transport.cork();
  state.transport.write(header);
  state.transport.write(payload);
  state.transport.uncork();

  return "ok";
}
