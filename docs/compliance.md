# ws surface compliance map

The upstream `ws` API reference is vendored at [ventiws.md](ventiws.md). This
directory maps each item in that reference to the ventiws module that implements it
and to its status.

The pinned contract is `ws` 8.22.0 with `@types/ws` 8.18.2. Both are
devDependencies, so the conformance suite can run the two implementations side
by side. The public type surface is the vendored declaration file
`src/types/ws.d.ts`.

| Document                                                                                   | Question it answers                                                           |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| [COMPATIBILITY.md](../COMPATIBILITY.md)                                                    | Which behaviour is verified, and by which test?                               |
| [adr/0001-transport-and-framing-ownership.md](adr/0001-transport-and-framing-ownership.md) | Why Node owns the socket and Zig owns the frame codec, and what was rejected  |
| [adr/0004-tachyon-native-engine.md](adr/0004-tachyon-native-engine.md)                     | Why the native engine and codec dependencies moved to Tachyon                 |
| [docs/compliance-api.md](compliance-api.md)                                                | Which module implements each `ws` API item?                                   |
| [docs/compliance-error-codes.md](compliance-error-codes.md)                                | Which `WS_ERR_*` codes and environment variables can occur, and which cannot? |
| [docs/ventiws.md](ventiws.md)                                                              | What does `ws` do? The contract, not a feature list.                          |

## Status vocabulary

| Status        | Meaning                                                                         |
| ------------- | ------------------------------------------------------------------------------- |
| `done`        | Implemented and covered by a passing evidence test                              |
| `partial`     | Exists in a limited form; the row names what is missing                         |
| `todo`        | Planned, not implemented                                                        |
| `deferred`    | Out of scope until the named prerequisite lands                                 |
| `unreachable` | No counterpart by construction; the row states the architecture that removes it |

`unreachable` is not a polite word for `todo`. It means no implementation is owed,
so a row marked it must name the decision that removes the item rather than the work
that would add it.

## Rules for these tables

- A row is only `done` when its evidence test exists and passes. A test that is
  written but failing is not evidence.
- Every status is traceable to a module under `src/` and, where one exists, to a
  test under `tests/`. A row with neither is a claim, not a status.
- A row whose behaviour diverges from `ws` says so in the note and names the
  file that records the divergence.
- `partial` is not a polite word for `todo`. It means the surface exists, a
  caller can reach it, and something observable is missing. The note says what.
- A comparison is evidence only if its reference leg can fail. A conformance
  scenario that runs both implementations against a stub, or against a harness
  that answers `send` and `close` from memory, asserts nothing about the
  ordering the row is about; the fix is a real peer on each leg, and the row
  says so when the evidence changes.
- Update the affected row in the same change that moves the status.

## Where the surface stands

Two socket routes, and the tables name one or the other throughout:

- **codec route**: `WebSocketServer` builds a Node `http.Server`, answers the `upgrade`
  request in `src/compat/server/upgrade.ts`, adopts the resulting `Duplex` in
  `src/compat/socket/attach.ts`, and hands its bytes to the Zig frame codec in
  `src/compat/socket/codec-inbound.ts`. This is the route every public surface reaches.
- **engine route**: a socket created by `attachNativeSocket`, which the facade's
  constructors never call. It is exercised by `tests/binding/` and `bench/`, and
  it is where Tachyon's own RFC 6455 engine is measured.

Node keeps the transport and the Zig codec keeps the framing on the public codec
route and in the client role; the development engine route instead binds its own
listener and runs Tachyon's split connection layer. The client masks and a server
must not. The rejected alternatives are in
[ADR 0001](adr/0001-transport-and-framing-ownership.md), and
[ADR 0004](adr/0004-tachyon-native-engine.md) records the Tachyon migration.

`COMPATIBILITY.md` carries a "What is still outstanding" section. A row is listed there
when it is short of `ws` behaviour rather than short of evidence, and the section says
which of the two it is.

## Running the Autobahn suite

`autobahn.yml` builds the public bundle and addon, then runs the SHA-pinned
`farbenbuilds/autobahn-action` against `tests/autobahn/echo-server.mjs`. A
four-entry matrix selects groups 1-7 and 9-11, then 12, 13.1-13.3, and 13.4-13.7,
so the union is the full 517-case selection with no exclusions. Each slice sets
`fail-on: failed`, so a failed case fails that job; the action starts the fuzzing
container, annotates failures, and uploads its raw report as
`autobahn-report-<slice>` on every outcome. The action also sets
`PYPY_GC_NURSERY=4MB` on the container so PyPy's cache-sized GC nursery cannot
exhaust an 8 GiB runner.

The target is a standalone `WebSocketServer` from the built `ventiws` package
with `permessage-deflate` enabled; it echoes each message with its original
opcode. Run it locally with `pnpm build` and
`node tests/autobahn/echo-server.mjs`, then point the fuzzing client at
`ws://127.0.0.1:9001`.
