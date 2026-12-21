# ventiws Codebase

## Boundaries

TypeScript owns the public surface: option normalization and validation, the
listener registry and event dispatch, the Node HTTP upgrade path, and the client
handshake. Zig owns the protocol: header parsing, framing, masking, UTF-8
validation, fragmentation, control frames, `permessage-deflate`, backpressure, and
the engine's own HTTP and WebSocket routing. Nothing but a Node-API call crosses
the line, and every value crossing it is a primitive, a slice the callee copies,
or a status ordinal TypeScript maps to a named union.

| Crossing             | TypeScript owns                                   | Zig owns                                                                                |
| -------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Public options       | `src/compat/options/{shared,server,client}.ts`    | `src/engine/server/options.zig` trusts the result                                       |
| Message bytes in     | `src/compat/socket/codec-inbound.ts`              | `src/engine/codec/receive.zig`, `driver.zig`                                            |
| Message bytes out    | `src/compat/socket/codec-send.ts`                 | `src/engine/codec/encode.zig`, `outbound.zig`, over Tachyon's re-exported `zslay.frame` |
| Codec handle         | `src/binding/codec-create.ts`                     | `src/engine/codec/handles.zig`, `handles-table.zig`                                     |
| Codec refusal        | `src/compat/socket/codec-refusal.ts`              | `src/engine/ffi/codec_status.zig`                                                       |
| Engine listener      | `src/binding/server.ts`                           | `src/engine/ffi/server_io.zig`, `server/server.zig`                                     |
| Engine connection    | `src/binding/socket.ts`                           | `src/engine/ffi/socket_io.zig`, `socket/socket_ops.zig`                                 |
| Engine thread events | `src/binding/native.ts` dispatch callback         | `src/engine/channel/{callbacks,ring,events}.zig`                                        |
| Compiled capacities  | `src/binding/codec-limits.ts`, `native-limits.ts` | `src/engine/ffi/limits_io.zig:engine_limits`                                            |
| ABI declaration      | `src/binding/native.ts`                           | `src/lib.zig`                                                                           |

`src/types/ws.d.ts` is a vendored copy of the DefinitelyTyped `ws` declarations
(`@types/ws` 8.18.2, MIT), with only the `export =` footer adapted to ESM type
exports. It is the single declaration site for the public type surface,
`src/index.ts` re-exports it, and every stage of the pipeline after it is
generated from it.

## Layout

```text
engine_tests.zig
src/
├── index.ts
├── lib.zig
├── engine_exports.zig
├── binding/
├── builds/
│   └── targets/
├── compat/
│   ├── client/
│   ├── events/
│   ├── extensions/
│   ├── options/
│   ├── server/
│   └── socket/
├── engine/
│   ├── channel/
│   ├── codec/
│   ├── ffi/
│   ├── server/
│   └── socket/
├── logging/
├── protocol/
└── types/
tests/
├── root.zig
├── channel/
├── codec/
├── ffi/
├── server/
├── socket/
└── ...vitest suites...
```

`build.zig` delegates to `src/builds/orchestrator.zig`; `build.zig` and
`build.zig.zon` stay at the repository root so the `napi-zig` CLI runs there
without a working-directory flag.

| Directory             | What it is for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/compat/`         | The `ws`-shaped facade: everything a consumer can reach, split by the surface it implements. `socket/` holds the socket record and the codec-route modules, `server/` the Node upgrade path, `client/` the `http.ClientRequest` handshake, `extensions/` the RFC 7692 negotiation, `events/` the listener registry, `options/` the normalizers. No native call is made from here; each one goes through `src/binding/`.                                                                                                                                                                                                                                                                                                                                                           |
| `src/binding/`        | The typed addon ABI. `load.ts` resolves the published codec `ventiws.node` and resolves the bundled Windows x64 addon from the main package's `dist`; `load-engine.ts` resolves the development-only `ventiws-engine.node`; `open.ts` loads either through the runtime's CommonJS loader (`require` on Node and Bun); `runtime.ts` names the host; `host-libc.ts` names its libc; `native.ts` declares the codec and engine ABI split; `handle.ts` packs the connection handle; and the rest wrap one call each. `codec-limits.ts` exposes `engineLimits()` and `native-limits.ts` types it; `server.ts` re-exports it. A new native entry point needs a row in `native.ts` and a wrapper here.                                                                                   |
| `src/engine/codec/`   | The RFC 6455 frame codec, and the module the public surface actually frames with. `receive.zig` keeps per-connection receive state, `driver.zig` is the feed loop, `header.zig` parses base headers, `fragments.zig`, `accumulate.zig`, and `complete.zig` reassemble, `encode.zig`, `encode-header.zig`, and `outbound.zig` write, `deflate.zig`, `inflate.zig`, and `rsv1.zig` are RFC 7692 over Tachyon's native `Deflater`/`Inflater`, and `handles.zig` owns the codec table. Validation and masking delegate to pinned Tachyon/zslay primitives (`tachyon.Utf8State`, `unmask_at`), and the frame state machine and header primitives underneath it are `zslay`, re-exported through the pinned `tachyon` dependency. It never sees a socket.                               |
| `src/engine/channel/` | The only path an engine thread has to JavaScript: a bounded single-producer ring in `ring.zig`, a fixed event vocabulary in `events.zig`, and the threadsafe-function bridge in `callbacks.zig`, which renders on the main thread and allocates nothing on the engine thread.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/engine/ffi/`     | The Node-API entry points, one file per plane, matching `src/lib.zig` line for line. `server_io.zig` and `socket_io.zig` resolve a generation-checked handle before touching anything; `codec_*.zig` is the codec's half; `limits_io.zig` exposes the compiled capacities to both addons; `socket_pump.zig` writes staged outbound payloads to each connection's Tachyon split write half; `socket_inbound.zig` takes and purges inbound messages and counts drops.                                                                                                                                                                                                                                                                                                               |
| `src/engine/server/`  | The engine listener over Tachyon's split, handshake, and transport layers: `server.zig` is the create/listen/close/finalize lifecycle, `instance.zig` the live record and the instance table, `registry.zig` the bounded slot table, `options.zig` the trusted `ListenConfig` and `ServerConfig`, `connections.zig` the accept loop and admission, `accept.zig` the POSIX poll and Windows cancelable accept wait, `connection.zig` the per-connection fixed buffers and serialized write path, `handshake.zig` the HTTP upgrade and permessage-deflate negotiation, `compression.zig` the per-connection `Deflater`/`Inflater` storage, `session.zig` the per-connection serve loop, `inbound.zig` the inbound message path, `server_cleanup.zig` the environment teardown hook. |
| `src/engine/socket/`  | The per-connection slab on the engine route: `handles.zig` packs state and generation into one atomic word, `socket.zig` is the record and its terminal latch, `socket_ops.zig` the outbound transitions, `payload.zig` the staging ring, `queues.zig` the per-server FIFO over it, `status.zig` the state and operation vocabulary.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/builds/`         | The Zig build graph, one concern per file. `build.zig` only calls `orchestrator.inject(b)`; `vendor.zig` configures the pinned Tachyon dependency and reads its version, `platforms.zig` resolves the published platform manifest, `testing.zig` owns the unit-test step, and `targets/` holds the default target query. The orchestrator emits the public `ventiws.node` and, unless `-Dengine-addon=false`, the development `ventiws-engine.node`, and re-applies the requested optimize mode after upstream napi-zig's npm path ignores it. `build.zig.zon` at the root pins `tachyon` and `napi_zig`; Tachyon owns its transitive `zslay` pin, so the graph carries one copy.                                                                                                 |
| `tests/` (Zig suites) | One Zig unit suite per testable module under `tests/{channel,codec,ffi,server,socket}/**`, aggregated by `tests/root.zig` and entered through the repository-root `engine_tests.zig`. `zig build test` runs it. The engine-coupled `session` and `connections` modules keep their coverage in `tests/binding/` instead of here.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/logging/`        | The process-wide ANSI lifecycle logger and startup splash, reached only through the `ventiws/logging` subpath. The compat lifecycle seams call it; the per-message path does not. It is on by default, with `VENTIWS_LOG=0` as the load-time switch. [docs/logging.md](docs/logging.md) owns the format and API.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/types/`          | Type-only modules: the vendored `ws.d.ts` contract and the internal event maps, option records, and status unions. A public type is declared in one place and re-exported, never restated per module.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/protocol/`       | `close-codes.ts`, the RFC 6455 close codes and their predicates. Framing and backpressure policy live in Zig, so there is nothing else here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## The two routes

Two paths carry a frame to a peer. Both go through `src/binding/`, and past that
they share no code.

**The codec route is the public one.** Node's `http.Server` answers the `upgrade`,
`src/compat/server/upgrade.ts` adopts the `Duplex`, and a Zig codec behind a
Node-API handle does the framing for bytes read from and written to that stream.
`src/compat/socket/attach.ts` and `codec-inbound.ts` feed it, `codec-send.ts` and
`codec-outbound.ts` drive it, and the client route (`src/compat/client/dial.ts`)
uses the same codec over `http.ClientRequest`.

**The engine route is Tachyon's.** Tachyon binds its own listener and routes its
own `WebSocket` over the server and socket handles in
`src/binding/{server,socket}.ts`. It is reached only from `tests/binding/` and
`bench/`: the public `ws` surface cannot use it, because the engine route owns
its own listener and a connection thread, while the facade is built on Node's
`http.Server` and `upgrade`.

The routes are different native artifacts. The published `ventiws.node` carries
only the codec route: Tachyon's codec and deflate primitives, with its
transitive `zslay` codec and no engine listener. The development-only
`ventiws-engine.node` carries the codec plus the engine route and is built by
`pnpm build:binding`; release builds pass `-Dengine-addon=false` and publish
only the codec artifact. `loadAddon()` never sees the engine addon, and
`loadEngineAddon()` never falls back to the public one. Windows x64 is the
packaging exception: its codec addon is built on `windows-2025`, smoke-tested
there, and bundled into the main package as `dist/ventiws-win32-x64.node`
rather than published as a separate binding package.

[docs/adr/0001-transport-and-framing-ownership.md](docs/adr/0001-transport-and-framing-ownership.md)
records why the routes fall where they do,
[docs/adr/0003-codec-only-public-addon.md](docs/adr/0003-codec-only-public-addon.md)
records why the engine route is not published, and
[docs/adr/0004-tachyon-native-engine.md](docs/adr/0004-tachyon-native-engine.md)
records the migration to Tachyon.

## Lifetime rules

1. **No engine pointer outlives the call that produced it.** A slab, a ring, or a
   handle table is owned by the module that carved it; the only thing that crosses
   is a generation-checked handle or a `Buffer` the callee copies. That is what
   makes a stale call a typed `invalid-handle` instead of a use-after-free.
2. **A buffer handed to `send` is borrowed for the call only.** The engine copies
   the bytes into its staging ring before returning, so retaining or freeing the
   `Buffer` afterwards changes nothing, and the engine never holds a JavaScript
   allocation across a return.

What a handler sees is already a copy, so retaining `data` after a `message`
callback is safe, exactly as it is in `ws`.

## Data flow

Inbound, codec route:

1. `Duplex` read in `src/compat/socket/codec-inbound.ts`
2. `feedCodec` in `src/binding/codec.ts`
3. `codec_feed` in `src/engine/ffi/codec_io.zig`
4. `driver.feed` over `receive.zig` in `src/engine/codec/`
5. decoded events in `src/engine/codec/events_store.zig`
6. `selectCodecEvent` and `takeCodecEvent` in `src/binding/codec.ts`
7. `deliver` in `src/compat/socket/codec-events.ts`
8. `emitEvent` in `src/compat/events/emitter.ts`

Outbound, codec route:

1. `sendData` in `src/compat/socket/send.ts`
2. `sendFramed` in `src/compat/socket/codec-send.ts`
3. `writeFrame` in `src/compat/socket/codec-outbound.ts`
4. `encodeCodecFrame` in `src/binding/codec-encode.ts`
5. `codec_encode` in `src/engine/ffi/codec_encode.zig`
6. `encode` in `src/engine/codec/encode.zig`
7. `Duplex` write

On the engine route both lists are Tachyon's own read and write path:
`src/engine/server/session.zig` reads frames, `src/engine/server/inbound.zig`
stages messages into `src/engine/socket/queues.zig`, and `src/binding/inbound.ts`
takes them out. Outbound staging in `src/engine/socket/payload.zig` is drained by
`src/engine/ffi/socket_pump.zig` into each connection's bounded outbox in
`src/engine/server/write_queue.zig`; a per-connection writer thread in
`src/engine/server/connection_write.zig` frames and flushes through Tachyon's
split writer while the Node main thread stays non-blocking.

## Ownership

| Concern                          | Owner      | Rule                                                                          |
| -------------------------------- | ---------- | ----------------------------------------------------------------------------- |
| Public API shape and defaults    | TypeScript | Mirrors `ws`; validated before any native call                                |
| Option validation                | TypeScript | Explicit per-field checks; no coercion of untrusted input                     |
| Connection and parser state      | Zig        | Fixed-capacity slabs owned by the module that carved them                     |
| Frame assembly, masking, UTF-8   | Zig        | `src/engine/codec/`, with the bounds check in the same language as the buffer |
| Outbound queues and backpressure | Zig        | Bounded; overflow reports a typed status instead of allocating                |
| Message payloads observed by JS  | Node       | Copied into a Node-owned `Buffer` before a handler runs                       |
| Event dispatch                   | TypeScript | Explicit listener arrays; no emitter inheritance                              |
| Transport, upgrade, client dial  | Node       | `node:http`, `node:net`, `node:tls`; the `ws` drop-in property depends on it  |

Every value crossing the boundary is a primitive, a slice the callee copies, or a
status ordinal. Numeric statuses are mapped to the `EngineStatus` union in
`src/types/status.ts` before they reach a consumer, and a new member turns
`applySendStatus` in `src/compat/socket/send.ts` into a type error rather than a
silent no-op.

## Capacities

Every one is a `comptime` constant, so it is a property of the build.
`engineLimits()` in `src/binding/codec-limits.ts` reports seven compiled counts
to JavaScript (five engine capacities plus the two codec ceilings), typed by
`src/binding/native-limits.ts`; the rest are internal to the module that
declares them.

| Constant                           | Value      | Declared in                           | Why that number                                                                                                                                       |
| ---------------------------------- | ---------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `message_capacity`                 | 65536      | `src/engine/server/capacities.zig:7`  | The conformance suite's largest group-1 payload, so nothing it asks for is above the cap                                                              |
| `frame_capacity`                   | 65536      | `src/engine/server/capacities.zig:10` | A frame can never exceed a message, so it tracks it                                                                                                   |
| `write_queue_capacity`             | 131072     | `src/engine/server/capacities.zig:23` | A maximum frame plus its header; equal to `message_capacity` the header has nowhere to land and the payload is dropped                                |
| `connection_capacity`              | 128        | `src/engine/server/capacities.zig:4`  | The per-connection footprint is the fixed Tachyon connection buffers plus both staging rings, so this is the main memory knob                         |
| `inbound_slots`                    | 64         | `src/engine/server/capacities.zig:19` | The burst budget: the engine cannot stop reading once a consumer falls behind, so this is 4 MiB per server at the cap                                 |
| `outbound_slots` (`payload_slots`) | 8          | `src/engine/server/capacities.zig:13` | An outbound payload is taken by the pump that staged it, so the ring only has to outlast one write                                                    |
| `message_floor`                    | 8192       | `src/engine/codec/capacities.zig:8`   | A codec's first reassembly allocation, paid by every connection that ever exists, so too large costs the floor and too small only costs reallocations |
| `outbound_floor`                   | 1024       | `src/engine/codec/capacities.zig:11`  | The first frame buffer; a frame is sized to the message on the first `encode`, so this only covers the small frames that dominate                     |
| `control_slots`                    | 8          | `src/engine/codec/capacities.zig:14`  | One 64 KiB socket read, Node's default high-water mark; a peer past it gets backpressure rather than a dropped ping                                   |
| `max_message_bytes`                | 4294967295 | `src/engine/codec/capacities.zig:5`   | The ceiling on `maxPayload`, which is a number width and not a buffer: a codec's buffers are runtime-sized and grow into it                           |
| `initial_boundaries`               | 16         | `src/engine/codec/fragments.zig:8`    | Reserved fragment boundaries before a peer has fragmented anything, 64 bytes per connection                                                           |
| `max_fragments`                    | 16384      | `src/engine/codec/capacities.zig:17`  | Matches `ws`'s default, which `ws` treats as a policy failure closed with 1008                                                                        |

`maxPayload` moves none of them. It sizes a codec's runtime buffers, and
`max_message_bytes` is the only bound it meets. `maxFragments` is measured against
`max_fragments`, and its allocation starts at `initial_boundaries` and doubles, so
a peer that never fragments costs 64 bytes.
