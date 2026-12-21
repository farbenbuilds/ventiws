# ADR 0004: migrate the native engine to Tachyon

- Status: accepted
- Date: 2026-12-21
- Decides: the native engine and dependency graph for both addons, the Zig
  toolchain pins, and the Zig test-tree layout
- Affects: `build.zig.zon`, `src/builds/**`, `src/engine/**`, `src/binding/**`,
  `src/compat/**`, `engine_tests.zig`, `tests/**`, `flake.nix`,
  `docs/addon-size.md`, `docs/forks.md`, `THIRD_PARTY_NOTICES.md`

## Context

ADRs 0001-0003 built on uWebZockets 2.0.6, a direct `zslay` pin, and a direct
libdeflate build. That graph compiled BoringSSL, lsquic, zlib, and a vendored
libdeflate copy, left the development engine addon around 14.4 MB, and still
required Zig 0.16.0. It also made `permessage-deflate` decline windows below 15,
left the engine route's app-initiated close unsupported, and kept the Zig unit
suites under `src/engine-tests/`.

Tachyon 0.1.6 is the first-party Zig 0.17.1 engine with a zslay re-export, a
caller-storage RFC 7692 payload codec over Zig's `std.compress.flate`, split
connection halves, and a native handshake. Upstream `yuku-toolchain/napi-zig`
supports Zig 0.17 without a local fork.

## Decision

- Build both addons on Tachyon `0.1.6`. Root `build.zig.zon` pins only
  `tachyon` and upstream `napi_zig`; Tachyon owns the transitive `zslay` `0.6.1`
  pin, so there is one copy and no direct fork.
- Remove uWebZockets, direct `zslay` and libdeflate pins, BoringSSL, lsquic,
  zlib, and the associated C build files. `http3Available()` returns `false`
  because Tachyon has no HTTP/3 implementation.
- Pin the toolchain to Zig 0.17.1 via zig-overlay on `nixos-unstable`. Upstream
  `napi-zig` is pinned to the `zig-0.17` branch commit; `src/builds/orchestrator.zig`
  re-applies the requested optimize mode so release builds remain `ReleaseSafe`.
- Build the engine route on Tachyon's split connection, handshake, and transport
  layers with caller-owned per-connection storage (`src/engine/server/`), while
  the public `ventiws.node` keeps only the codec route.
- Both routes use Tachyon's native RFC 7692 codec and support every legal
  window 8..15. The public negotiation always writes and requires both
  `no_context_takeover` parameters, declining context takeover in both
  directions; compressed sends in fragments remain uncompressed.
- Frame an app-initiated engine-route close once and enter `CLOSING`, rather than
  reporting a policy violation.
- Move the Zig unit suites from `src/engine-tests/**` to the repository-root
  `tests/{channel,codec,ffi,server,socket}/**`, aggregated by `tests/root.zig`
  and entered through root `engine_tests.zig`. Zig formatting covers `src`,
  `tests`, `build.zig`, and `engine_tests.zig`.
- Ship the Windows x64 codec addon inside the main `ventiws` package as
  `dist/ventiws-win32-x64.node`, built and smoke-tested on a native
  `windows-2025` shard. The six existing npm packages keep their trusted
  publishers; the development engine route compiles on Windows and remains
  runtime-tested on Linux.

## Consequences

**Accepted.**

- Both artifacts are pure Zig over Tachyon and its transitive `zslay`; no C
  TLS, QUIC, compression, or event-loop library is linked. The current local
  ReleaseSafe checkout build on x86_64-linux measures `ventiws.node` at 371,952
  bytes and `ventiws-engine.node` at 5,513,776 bytes
  ([addon-size.md](addon-size.md)).
- Every legal RFC 7692 window negotiates without the old below-15 refusal, and
  the engine route close and root Zig test layout are covered by
  `tests/compat/socket/close.test.ts` and `zig build test`
  ([COMPATIBILITY.md](../COMPATIBILITY.md)).
- `docs/forks.md` records no carried fork, and `THIRD_PARTY_NOTICES.md` lists
  the actual current components.

**Rejected.**

- _Keep uWebZockets or carry a local `napi-zig` fork._ The migration removes
  the C and TLS/QUIC surface and uses upstream Zig 0.17 support directly.
- _Keep declining RFC 7692 windows 8..14._ Tachyon's stored-block fallback makes
  every legal window valid without a second compression library.
- _Leave Zig tests under `src/`._ The root `tests/` tree is the single test
  layout and keeps `zig fmt` and `zig build test` roots together.

## What this does not decide

- The compiled capacities (`message_capacity` 64 KiB, `inbound_slots` 64,
  `connection_capacity` 128) and the 64 KiB engine-route burst behavior are
  unchanged by this migration.
