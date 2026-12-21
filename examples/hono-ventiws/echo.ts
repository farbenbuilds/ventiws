export type EchoSocket = {
  send(source: string | ArrayBuffer): void;
};

type EchoMessageEvent = {
  readonly data: unknown;
};

export function echoMessage(event: EchoMessageEvent, ws: EchoSocket): void {
  // SAFETY: @hono/node-server emits only string for text and ArrayBuffer for binary frames.
  ws.send(event.data as string | ArrayBuffer);
}
