import { serve, upgradeWebSocket } from "@hono/node-server";
import { Hono } from "hono";
import { WebSocketServer } from "ventiws";
import { echoMessage } from "./echo.ts";

const app = new Hono();

app.get(
  "/ws",
  upgradeWebSocket(() => ({
    onMessage: echoMessage,
  })),
);

/// `noServer` hands the upgrade to Hono via @hono/node-server's `serve` hook.
const wss = new WebSocketServer({ noServer: true });

const port = Number(process.env.PORT ?? 0);

serve({ fetch: app.fetch, port, websocket: { server: wss } }, (info) => {
  console.log(`listening on http://localhost:${info.port}`);
});
