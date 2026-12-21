/// Raw TCP wire helpers for the engine-route tests.

import type { Socket } from "node:net";
import { openSocket, readResponse, TEST_TIMEOUT_MS } from "./codec-net";

export type Frame = { readonly opcode: number; readonly payload: Buffer };

export function nextFrame(socket: Socket): Promise<Frame> {
  return new Promise((resolve, reject) => {
    let seen = Buffer.alloc(0);
    const timer = setTimeout(() => finish(new Error("frame idle")), TEST_TIMEOUT_MS);

    function finish(error: Error | null, frame?: Frame): void {
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onError);

      if (error !== null) reject(error);
      else if (frame !== undefined) resolve(frame);
    }

    function onError(error: Error): void {
      finish(error);
    }

    function onData(chunk: Buffer): void {
      seen = Buffer.concat([seen, chunk]);

      if (seen.length < 2) return;
      const short = seen[1] ?? 0;
      let length = short & 0x7f;
      let offset = 2;

      if (length === 126) {
        if (seen.length < 4) return;
        length = seen.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (seen.length < 10) return;
        length = Number(seen.readBigUInt64BE(2));
        offset = 10;
      }

      if (seen.length < offset + length) return;

      const frame = {
        opcode: (seen[0] ?? 0) & 0xf,
        payload: seen.subarray(offset, offset + length),
      };

      finish(null, frame);
    }

    socket.on("data", onData);
    socket.on("error", onError);
  });
}

export async function rawClient(port: number, extensions = ""): Promise<Socket> {
  const socket = await openSocket(port);

  const headers = [
    "GET / HTTP/1.1",
    "Host: 127.0.0.1",
    "Upgrade: websocket",
    "Connection: Upgrade",
    "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
    "Sec-WebSocket-Version: 13",
  ];

  if (extensions !== "") headers.push(`Sec-WebSocket-Extensions: ${extensions}`);
  socket.write(`${headers.join("\r\n")}\r\n\r\n`);
  await readResponse(socket);

  return socket;
}

export function maskedFrame(opcode: number, payload: Buffer, rsv1 = false): Buffer {
  const mask = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);
  const body = Buffer.from(payload);

  for (let index = 0; index < body.length; index += 1) body[index] ^= mask[index & 3] ?? 0;

  return Buffer.concat([
    Buffer.from([0x80 | (rsv1 ? 0x40 : 0) | opcode, 0x80 | body.length]),
    mask,
    body,
  ]);
}

function readHead(socket: Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    let seen = Buffer.alloc(0);
    const timer = setTimeout(() => reject(new Error("response head idle")), TEST_TIMEOUT_MS);

    const onData = (chunk: Buffer): void => {
      seen = Buffer.concat([seen, chunk]);
      const end = seen.indexOf("\r\n\r\n");

      if (end === -1) return;
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onError);
      resolve(seen.subarray(0, end).toString("latin1"));
    };

    const onError = (error: Error): void => {
      clearTimeout(timer);
      reject(error);
    };

    socket.on("data", onData);
    socket.on("error", onError);
  });
}

export async function responseFor(port: number, request: string): Promise<string> {
  const socket = await openSocket(port);

  try {
    const head = readHead(socket);
    socket.write(request);

    return await head;
  } finally {
    socket.destroy();
  }
}
