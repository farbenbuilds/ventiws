# Dependency pins and forks

A fork is a maintenance obligation, not a new dependency. Every fork stays
tracked against its upstream, carries the smallest possible patch, and is
re-synced on every upstream release. A fork whose patch has been accepted
upstream is retired in the same change.

This tree currently carries **no first-party fork**: the native graph is built
from upstream `yuku-toolchain/napi-zig` and the first-party `farbenbuilds/tachyon`
release, and Tachyon owns the transitive `zslay` pin. Keep this file updated
whenever a pin moves or a fork becomes necessary.

## Tachyon and zslay

- Upstream: [farbenbuilds/tachyon](https://github.com/farbenbuilds/tachyon)
- Pin: release `v0.1.6`, fetched from the tagged archive and hash-pinned in
  `build.zig.zon`.
- Transitive codec: Tachyon's manifest pins
  [farbenbuilds/zslay](https://github.com/farbenbuilds/zslay) `v0.6.1`. There is
  no direct root `zslay` pin, so the graph carries one copy.
- License: MIT for both packages; see
  [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
- No private ventiws tag or patch is carried.

To advance: update the `tachyon` pin, regenerate the `zon2nix` files, update
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) and this file in the same
change, rebuild from a clean cache, then run the conformance suite, Autobahn,
and the addon-size measurements in [addon-size.md](addon-size.md).

## napi-zig

- Upstream: [yuku-toolchain/napi-zig](https://github.com/yuku-toolchain/napi-zig)
- Pin: the `zig-0.17` branch at commit
  `6794971cbc9d5dfc88b5e2f0babbf9208f01afb3` (the manifest reports package
  version `0.2.0`), pinned by git ref plus commit in `build.zig.zon`.
- No `farbenbuilds/napi-zig` fork is carried. The `napi-zig` CLI devDependency
  scaffolds and publishes the npm packages; `src/builds/orchestrator.zig`
  re-applies the requested optimize mode after the upstream npm cross-compile
  path ignores it, which is a build-graph step rather than a fork.

To advance: update the ref and commit pin (or switch to a release tarball),
regenerate the `zon2nix` files, update
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md), rebuild every published
platform, and run `tests/binding/addon.test.ts` plus `pnpm test`.

## If a fork becomes necessary

1. Branch from the upstream tag or commit and carry only the smallest patch.
2. Name the upstream file and behavior in this document.
3. Pin the fork by tag plus commit in `build.zig.zon`; never a moving branch.
4. Regenerate the `zon2nix` files and update
   [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) in the same change.
5. Rebuild from a clean cache, run `pnpm build:binding`, `pnpm test`, and
   `tests/tooling/artifacts.test.ts`, and confirm the release mode and public
   artifact load. Retire the fork when the patch is accepted upstream.
