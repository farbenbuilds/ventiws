# ventiws CI/CD Pipeline

Nine workflows touch the repository. Six gate a change: `ts-lint.yml`,
`zig-lint.yml`, `nix-lint.yml`, `ts-test.yml`, `zig-test.yml`, and
`autobahn.yml`. `perf.yml` reports, `bump.yml` advances the version and pushes
the release tag on a merge, and `publish.yml` publishes a release. A passing
pipeline is evidence for the configurations it exercised; it is not proof that
no memory or security defect remains.

## Job matrix

| Workflow       | Jobs                                                      | Triggers                                                                                                  | Gates on                                                                                     |
| -------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `ts-lint.yml`  | TypeScript and formatting                                 | push and pull request to `main` on a JS/TS or config path, manual                                         | `pnpm lint`, `pnpm format:check`, `pnpm typecheck`                                           |
| `zig-lint.yml` | Zig formatting                                            | push and pull request on `**.zig`, `build.zig`, `build.zig.zon`, `.github/workflows/zig-lint.yml`, manual | `zig fmt --check --exclude zig-pkg src build.zig`                                            |
| `nix-lint.yml` | Nix formatting                                            | push and pull request on `**.nix`, `flake.lock`, `.github/workflows/nix-lint.yml`, manual                 | `nix fmt -- --check` over tracked `.nix` files except `.zon.nix`                             |
| `ts-test.yml`  | Unit and boundary tests                                   | push and pull request to `main` on a JS/TS or config path, manual                                         | `pnpm build:binding`, then `tests/protocol` and `tests/compat/options`                       |
| `zig-test.yml` | Zig unit tests, Binding lifecycle tests                   | push and pull request on Zig, `src/`, `tests/`, `scripts/`, or config/manifest paths, manual              | `zig build test --summary all`; `pnpm build:binding`, `tsdown`, `typecheck:dist`, full suite |
| `autobahn.yml` | Autobahn engine gate, RFC 6455 conformance                | push and pull request on Zig, manifest, harness, or toolchain paths; weekly; manual                       | the committed known-failure baseline                                                         |
| `perf.yml`     | Echo throughput across five implementations               | push and PR on Zig, `bench/`, or toolchain paths (manifest and package on PR); nightly; manual            | nothing: it reports, and trusted `main` runs publish a durable record                        |
| `bump.yml`     | Advance the version, push the tag                         | push to `main`, manual                                                                                    | nothing: it commits the version and starts the publish                                       |
| `publish.yml`  | Platform build matrix, publish to npm, repair latest tags | a `v*` tag or manual version dispatch                                                                     | every platform builds and its addon loads and round-trips frames on tag pushes               |

Every gating workflow runs on `ubuntu-24.04`. Node is `node@24.22.1`, pnpm is
`12.4.2` through `pnpm/setup@v2`, Zig is `0.16.0` through
`mlugg/setup-zig@v2`, and `nix-lint.yml` installs neither. The musl publish job
runs in a `node:24-alpine` container and installs Zig 0.16.0 and pnpm 12.4.2
directly. The pnpm store is cached; the jobs that build the addon cache
`.zig-cache` and `zig-pkg` under a key hashing `build.zig`, `build.zig.zon`, and
`src/builds/**`, so a change to any of those is a cold build.

The six gating workflows are Linux-only. `publish.yml` is the exception: it
exists to produce artifacts rather than to gate a change, so its matrix is the
published set.

## Release and native matrix

`publish.yml` builds on the `v*` tag `bump.yml` pushes, or one pushed by hand.
A manual dispatch only repairs dist-tags for an already-published version. It is
the only workflow that builds anything but Linux, and the reason is that a
published addon has to exist for every platform the package claims to support.
Release directives, the version transition table, trusted-publisher setup, and
dist-tag recovery are in [CONTRIBUTE.md](CONTRIBUTE.md#releasing).

| Job             | Runner                                      | Platform built                                        |
| --------------- | ------------------------------------------- | ----------------------------------------------------- |
| `bindings`      | `ubuntu-24.04`                              | `linux-x64-gnu`                                       |
| `bindings`      | `ubuntu-24.04-arm`                          | `linux-arm64-gnu`                                     |
| `bindings`      | `macos-15-intel`                            | `darwin-x64`                                          |
| `bindings`      | `macos-15`                                  | `darwin-arm64`                                        |
| `bindings-musl` | `ubuntu-24.04` (`node:24-alpine` container) | `linux-x64-musl`                                      |
| `publish`       | `ubuntu-24.04`                              | the bundle, the staged manifests, and the npm publish |

One runner per platform, each native for the platform it builds. That is a
constraint rather than a preference. Zig's distribution carries no Apple SDK, so
a `darwin` target built anywhere else fails at link. The release path builds only
the codec addon (`-Dengine-addon=false`): it links `zslay` and a direct libdeflate
built for the host target, not the engine's BoringSSL, lsquic, or zlib. A cross
build would still put host-targeted libdeflate SIMD into another platform's
binary, a failure a green pipeline cannot catch. `-Dnpm-platform` narrows the
graph to the one target the runner owns.

`ubuntu-24.04-arm` is free on a public repository and hard-fails the workflow on
a private one, so going private silently loses a published platform.
`node:24-alpine` already carries a Node the JavaScript actions can run, which a
bare `alpine` image does not.

There is no `win32-x64` row. `napi_zig` 0.3.1 asks for `x86_64-windows-none`, an
ABI-less target with no `ws2_32` to link, so no Windows addon can be built on any
runner. It returns either with an in-repo compile step that asks for
`x86_64-windows-gnu` or with a fixed upstream release, and
`src/builds/platforms.zig` is where the reason is recorded.

Each shard runs `pnpm exec vitest run --no-file-parallelism
tests/binding/addon.test.ts tests/binding/codec` against the addon it just
built, so no platform is published on the evidence that it compiled. That loads
the artifact, reads its compiled capacities, and round-trips frames through the
native codec. It deliberately does not open a loopback connection: a release
gate that also depends on the runner's network configuration would block a
release for a reason that has nothing to do with the artifact, and the socket
suites already run in `zig-test.yml`.

`publish.yml` does not gate a pull request. A pull request that changes the
engine, the addon ABI, or the loader can be merged and still ship a broken
release, because nothing in the gating matrix runs a second platform.

It also cannot publish a Windows package, for the same reason it has no
`win32-x64` row. That is a packaging gap on top of a runtime one: the vendored
`xev` event loop fails `accept` and `read` with `error.Unexpected` on Windows, so
the engine binds and then cannot serve. Everything that does not open a socket
passes there, which is what the release smoke test is scoped to.

## Publishing

`publish.yml` holds no npm secret. `id-token: write` is the whole credential:
npm exchanges the run's OIDC token for a short-lived publish token, and the same
token signs the provenance attestation. Each of the six packages has a trusted
publisher on npm naming `publish.yml` and the `npm` environment, so a different
workflow cannot publish even with a valid OIDC token. All six need the record,
the five binding packages included; a missing one fails the publish at that
package with `ENEEDAUTH`. Each package's trusted publisher must also allow
dist-tag management over OIDC. Configuring these is a maintainer step with an
interactive 2FA challenge; [CONTRIBUTE.md](CONTRIBUTE.md#releasing) holds the
procedure.

The pipeline publishes the per-platform bindings before the main package, so a
main package is never on the registry pointing at bindings that are not there
yet. It checks the tag against `package.json` first, so a tag pushed by hand
cannot publish a version nobody released. A tag is the only way to start a
publish: `bump.yml` pushes it with the release app's installation token
(`RELEASE_APP_CLIENT_ID` and `RELEASE_APP_PRIVATE_KEY`), because a tag pushed
with `GITHUB_TOKEN` starts no run. The manual dispatch's `promote` job repairs
dist-tags with the same `npm` environment and npm 12.2.0 client, without
rebuilding or republishing; it runs `scripts/promote-latest.mjs`, which checks
that all six versions are visible before changing any tag and moves `ventiws`
last.

The publish is not transactional: a failure part way leaves the earlier packages
on the registry. `napi-zig publish` treats an already-published version as a
skip rather than an error, so a re-run of the same tag is safe. The manual
dispatch is only for versions already present on all six packages.

The `release` job runs only for a tag whose publish succeeded and writes the
GitHub Release from the changelog sections, marked a prerelease while the
version carries a prerelease component. It holds `contents: write` and no OIDC
grant.

## Lint and type gates

`oxlint` carries the rules a machine can check: no `class`, `this`, `extends`,
prototype mutation, `enum`, `any`, or emoji, with the `correctness` category and
the `import`, `oxc`, `typescript`, and `unicorn` plugins at `error`. It also
loads the vendored anti-slop plugin at `tools/oxlint/anti-slop/index.ts`, and
every evidence rule is enforced at `error` alongside the 150-line and comment
budgets. `oxfmt` formats TypeScript, JSON, and Markdown.
`scripts/check-conventions.mjs` runs inside `pnpm lint` and as a `lefthook` job
and adds what a linter cannot: the 150-line module budget, the comment budget,
`snake_case` Zig function names, `kebab-case` TypeScript filenames, and an emoji
scan. The vendored `src/types/ws.d.ts` is exempt.

`tsc --noEmit` runs `tsconfig.json` and then `tsconfig.test.json`, so the vitest
suites are typechecked even though vitest strips types. Weakening a compiler
option is a review-blocking change, not a lint fix.

## Tests

`ts-test.yml` builds the addon, then runs `tests/protocol` and
`tests/compat/options` and nothing else. The addon is present because
`normalizeServerOptions` reads the codec's compiled ceilings to refuse a
`maxPayload` above what the build supports, and that read loads the addon. The
list is an inclusion list for fast feedback on a pull request that touched
neither Zig nor the addon; coverage is `zig-test.yml`'s job.

`zig-test.yml` splits into two:

- `unit` runs `zig build test --summary all`, which compiles
  `src/engine_tests.zig` and the per-module suites under `src/engine-tests/`.
- `binding` runs `pnpm build:binding`, then `pnpm exec tsdown && pnpm run
  typecheck:dist` to check the built declarations through the `exports` map, then
  `pnpm exec vitest run --no-file-parallelism` for the whole suite. The suites
  run serially because each file builds and tears down a real engine server, and
  parallel invocation fails engine server creation intermittently on this
  runner.

## `ws` conformance

There is no workflow for this. The suite is `tests/conformance/`, it runs as
part of `zig-test.yml`'s whole-suite pass, and `pnpm test:compat` runs it alone.
Each scenario executes twice, once against the pinned `ws` 8.22.0 devDependency
and once against ventiws, and the two normalized event transcripts are compared.
It covers server construction options and defaults, accepted and rejected
upgrade handshakes, binary types, close and control frames, send options and
payloads, client handshake and refusal, and the Duplex stream adapter; compat
suites cover backpressure, `maxPayload`, deflate negotiation, and redirects.

A divergence fails the run. An intentional divergence needs an explicit
exclusion entry with a linked issue, so it cannot be merged silently; the
divergences that already exist are written up in
[COMPATIBILITY.md](COMPATIBILITY.md#error-shape-policy).

## Autobahn

`autobahn.yml` has two jobs. `gate` costs about 25 seconds and needs no
toolchain beyond Node: it checks out full history, restores the commit the suite
last passed on this ref from `.autobahn-watermark`, and diffs against it. Nothing
engine-relevant in the delta skips `fuzzing-client`. The two are separate jobs
because a skipped job renders grey with a reason and still satisfies a required
check, where a skipped step renders green and reads as a pass. Add `Autobahn
engine gate` to branch protection alongside the suite, or a failing gate leaves
the suite skipped rather than failed.

`fuzzing-client` builds the addon, runs `tests/autobahn/preflight.ts` to prove
the addon loads, pulls the fuzzing client by digest, and runs
`node tests/autobahn/run.ts --full` with `AUTOBAHN_SHARDS=4`, so every run is the
full 517-case selection. The target negotiates permessage-deflate, so the two
deflate groups are measured rather than reported UNIMPLEMENTED; the local
`pnpm test:autobahn` still defaults to the faster framing selection, which omits
those 216 cases. The scheduled and manual runs remain the weekly refresh of the
report. A run that passes writes its commit to the watermark cache, so a red
run is retried on the next push rather than recorded as tested. The report is
uploaded on every outcome, including failure.

The gate is a regression gate, not an exclusion list. Any failure outside
`tests/autobahn/baseline.json` fails the run, and a baseline entry that starts
passing fails the run until the list is shortened, so the list can only shrink.
Every case is still classified and counted, a case above the engine's compiled
message capacity is reported as `skipped-capacity` rather than as a pass or a
failure, and a truncated or foreign report fails on its totals. `NON-STRICT` is
tolerated because the fully conformant `ws` reference report carries it.

Sharding runs in-process: four concurrent fuzzing clients against four targets,
with each shard owning whole case groups so the union is the case set one
unsplit selection would pick. `tests/autobahn/shard-plan.test.ts` and
`tests/autobahn/shard-reports.test.ts` hold the partition and report assembly,
and `tests/autobahn/diff-gate.test.ts` holds the gate's path filter and the
workflow's to each other.

The recorded run, the per-group causes, and the procedure for re-recording the
baseline are in [COMPATIBILITY.md](COMPATIBILITY.md#rfc-6455-conformance) and
[docs/compliance.md](docs/compliance.md#re-recording-the-autobahn-baseline).

## Benchmark

`perf.yml` runs `pnpm build` and then `pnpm run bench`, which drives the public
facade, `ws`, the native engine route, `uWebSockets.js`, and Socket.IO through
one shared echo path and writes a JSON report with provenance and the raw
samples behind every median. The report is uploaded on every run, including
failures.

`ws` is the gate baseline and the facade is the candidate: the public surface
frames with the Zig codec route, so that is what the gate reads. The engine
route is a reference row, because the facade cannot use it and its per-message
thread crossing is context a reader should see. The comparison is read from the
run rather than from a status: the `Measure` step deliberately does not pass
`--gate`, because the gate fails when the facade's median falls more than ten
percent behind `ws` on the same host at any payload size. `pnpm bench --gate`
gives the same verdict locally. The harness's payload ceiling is 32 KiB, fixed
by the frozen v2 contract; a larger payload size is refused rather than compared
against an absent row.

`bench/contracts/echo_throughput_v2.env` is the frozen benchmark definition. A
report whose parameters drifted from it is refused at publication, so a durable
record can never describe a run the contract does not define. A trusted run on
`main` - push, nightly schedule, or manual dispatch - appends the record to the
bot-managed `benchmark-data` branch through `scripts/publish-bench-history.mjs`:
the canonical record, its raw report, the contract copies, the rolling index,
and a generated README. Records are immutable and re-publishing identical
content is idempotent. A new benchmark ID archives the previous series as
`index-<benchmark-id>.json`, so v1 records stay reachable.

The publish job is separate from the measuring job on purpose. The compare job
runs with `contents: read` and also handles pull requests; the `publish-history`
job holds `contents: write`, runs only for non-pull-request events on `main`,
checks out the trusted revision, and pushes as `github-actions[bot]`. A
pull-request run can therefore measure and upload its artifact but can never
write history, and a failing gate still publishes its evidence.

[docs/performance.md](docs/performance.md) is the developer-facing companion:
what each leg isolates, how to read the table, and how to cite a number.

## Cost per job

Every job that builds the addon is dominated by that build, not by the tests it
runs. The Zig cache key hashes `build.zig`, `build.zig.zon`, and `src/builds/**`,
so a change to any of those with no usable prefix restore compiles BoringSSL,
lsquic, libdeflate, and zlib from source, which is minutes on its own. Against a
warm cache the build is seconds.

| Job            | Most expensive step                                      |
| -------------- | -------------------------------------------------------- |
| `ts-lint.yml`  | `pnpm typecheck`, two full `tsc` programs                |
| `ts-test.yml`  | the addon build, on a cold Zig cache                     |
| `zig-test.yml` | the addon build, on a cold Zig cache                     |
| `autobahn.yml` | the addon build; the suite itself is seconds             |
| `perf.yml`     | `pnpm build`, addon plus bundle plus dts                 |
| `zig-lint.yml` | `zig fmt --check` over `src` and `build.zig`             |
| `nix-lint.yml` | the Nix install, once per runner                         |
| `publish.yml`  | the platform builds, one per target, on a cold Zig cache |

`autobahn.yml` sets `timeout-minutes: 60` on the suite job and `5` on the gate
for the cold path, not the warm one; `perf.yml` sets `45`. The rest use the
default and finish in a couple of minutes.

## Running a gate locally

| Workflow       | Local equivalent                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ts-lint.yml`  | `pnpm lint && pnpm format:check && pnpm typecheck`                                                                                                           |
| `zig-lint.yml` | `zig fmt --check --exclude zig-pkg src build.zig`                                                                                                            |
| `nix-lint.yml` | `nix fmt -- --check $(git ls-files '*.nix' \| grep -v '\.zon\.nix$')`                                                                                        |
| `ts-test.yml`  | `pnpm build:binding && pnpm exec vitest run tests/protocol tests/compat/options`                                                                             |
| `zig-test.yml` | `zig build test --summary all && pnpm test`                                                                                                                  |
| `autobahn.yml` | `pnpm test:autobahn`, or `pnpm test:autobahn -- --full`; needs Docker                                                                                        |
| `perf.yml`     | `pnpm build && pnpm bench`, or `pnpm build && pnpm bench --gate` for the verdict                                                                             |
| `publish.yml`  | `pnpm run build:bindings -- --platform=<one of the five>`, then `pnpm exec vitest run --no-file-parallelism tests/binding/addon.test.ts tests/binding/codec` |

`pnpm lint` already runs `scripts/check-conventions.mjs`. A full-tree
`pnpm exec lefthook run pre-commit --all-files` also runs the staged-file
hygiene checks in `scripts/check-staged.sh`, `scripts/zon2nix.sh` to mirror
`build.zig.zon`, `zig fmt` on staged Zig files, `oxlint --fix`, `oxfmt --write`,
and `pnpm typecheck` and `pnpm test` for staged TypeScript files. The
`commit-msg` hook refuses CI skip markers; see
[.github/COMMIT_CONVENTION.md](.github/COMMIT_CONVENTION.md).

## What a run does not cover

- Any gating workflow on a platform other than `ubuntu-24.04`.
  `publish.yml` builds and smoke-tests a second platform, but only on its own
  schedule: a pull request is gated on Linux alone.
- WebSocket traffic on Windows, and the suite files that open a socket. The
  vendored `xev` event loop completes `accept` and `read` with
  `error.Unexpected` on Windows, so the engine binds and then resets the peer.
  This is true of `main` as well, so a Windows checkout cannot run `pnpm test`
  green; `zig build test` and the suites that do not open a socket do pass
  there.
- `linux-arm64-musl`, `linux-arm-gnu`, `linux-arm-musl`, `freebsd-x64`,
  `android-arm64`, and every Windows triple. A published ventiws ships five
  platform packages and the loader names those five, so a host outside them
  installs cleanly and is told what exists rather than reaching a missing file.
  Windows is a deliberate gap, not an oversight: see the release matrix above.
- Any `ws` conformance scenario that the vendored `ws` 8.22.0 devDependency
  cannot itself satisfy; the two implementations are compared, so a `ws` defect
  is a shared blind spot.
- Fuzzing of the header parser, the mask/unmask path, or the fragment
  reassembler. Autobahn drives the protocol; it is not a fuzzer of the native
  layer.
- Load, soak, and leak testing at production concurrency.
  `tests/compat/client/backpressure.test.ts` covers repetition and a slow peer,
  not a loaded fleet.

Releasing is covered in [CONTRIBUTE.md](CONTRIBUTE.md#releasing).
