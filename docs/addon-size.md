# Native addon size

This document records the measured size of the current native artifacts and the
history behind the codec-only split. The objective is a smaller native artifact
without weakening `ws` compatibility or the runtime safety checks that guard
peer-controlled WebSocket bytes.

## What ships

The published addon is the **codec route** only. The public `ws` facade uses
Node's `http.Server` and `upgrade` event, and a Zig frame codec over the adopted
`Duplex`; it does not use the engine server route. ADR 0003 records that
boundary and [ADR 0004](adr/0004-tachyon-native-engine.md) records the migration
to Tachyon.

Current `ReleaseSafe` build measured in this checkout on x86_64-linux:

| Artifact              |     Bytes |    Approx |
| --------------------- | --------: | --------: |
| `ventiws.node`        |   371,256 | 362.6 KiB |
| `ventiws-engine.node` | 5,515,088 |  5.26 MiB |

Both artifacts are built from Tachyon `0.1.6` and its transitive `zslay` `0.6.1`
plus upstream `napi-zig`. The published `ventiws.node` carries the codec,
`engineVersion`, and `engineLimits`; the development-only `ventiws-engine.node`
additionally carries the engine server and socket ABI. The public artifact has
no `createServer`, `http3Available`, `sendSocket`, or `pumpSocket`.
`http3Available()` on the engine addon returns `false` because Tachyon has no
HTTP/3 implementation. No C TLS, QUIC, compression, event-loop, or other
vendored C library is linked.

`tests/tooling/package.test.ts` guards the host public artifact against the
600,000-byte `linux-x64` ceiling. `tests/binding/addon.test.ts` covers the
public artifact's exports and compiled capacities, and
`tests/binding/engine-addon.test.ts` covers the development engine addon.

## Pre-Tachyon history

Before ADR 0004, the addon was built on uWebZockets `2.0.6`, direct `zslay`, and
libdeflate; the engine compiled BoringSSL, lsquic, zlib, and its own libdeflate
copy. ADR 0003 split the published codec-only addon from the development engine
addon and brought the codec artifact to about 470 KB (465,912 bytes on
x86_64-linux-musl and 470,784 bytes on x86_64-linux-gnu), while the development
engine artifact stayed around 14.4 MB (14,407,576 bytes on x86_64-linux-musl
with the section flags). Those figures are historical; uWebZockets and its C
libraries are no longer in the tree.

The optimization-mode comparison from that era remains evidence against
shipping a smaller mode:

| Historical build                           |      Bytes | Delta from baseline |
| ------------------------------------------ | ---------: | ------------------: |
| uWebZockets 1.8.0, `ReleaseSafe`           | 15,016,880 |            baseline |
| uWebZockets 1.8.0, `ReleaseFast`           | 14,869,216 |   -147,664 (-0.98%) |
| uWebZockets 1.8.0, `ReleaseSmall`          | 13,968,784 | -1,048,096 (-6.98%) |
| uWebZockets 2.0.5, `ReleaseSafe`, sections | 14,407,576 |   -609,304 (-4.06%) |

`ReleaseSmall` remains rejected for the default release. The Tachyon migration
removes the C dependency families from the graph instead of trading runtime
safety for a compiler mode.

## Reproduce

```sh
pnpm build:binding
stat -c '%s %n' zig-out/lib/ventiws.node zig-out/lib/ventiws-engine.node

node -e 'const a=require("./zig-out/lib/ventiws.node"); console.log(Object.keys(a).sort().join("\n"))'
node -e 'const a=require("./zig-out/lib/ventiws-engine.node"); console.log(a.engineVersion(), a.http3Available())'

node scripts/build-bindings.mjs --platform=linux-x64-gnu
stat -c '%s %n' npm/ventiws/@ventiws/binding-linux-x64-gnu/ventiws.node
```

The arm64, Darwin, and Windows sizes are produced by their native publish
shards; each shard builds on its own platform rather than cross-compiling from
this host. Windows x64's addon is bundled into the main package as
`dist/ventiws-win32-x64.node` rather than published as a separate binding.
`tests/tooling/package.test.ts` guards the public artifact ceiling.
