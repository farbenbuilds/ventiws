// The Autobahn action starts this process and probes ws://127.0.0.1:9001. Importing the
// built package measures the shipped `ws` surface rather than the engine addon alone.
import { WebSocketServer } from "ventiws";

const PORT = Number(process.env.PORT ?? 9001);

const server = new WebSocketServer({
  host: "127.0.0.1",
  port: PORT,
  perMessageDeflate: true,
  maxFragments: 65_537,
});

server.on("connection", (socket) => {
  // A peer that vanishes mid-case must not take the target down before the report.
  socket.on("error", () => undefined);
  socket.on("message", (data, isBinary) => socket.send(data, { binary: isBinary }));
});

server.on("listening", () => {
  const port = server.address()?.port ?? PORT;
  process.stdout.write(`echo target listening on ws://127.0.0.1:${port}\n`);
});

server.on("error", (error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exit(1);
});
