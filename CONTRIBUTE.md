# Contributing to ventiws

Focused changes that preserve `ws`-compatible behavior, end-to-end type safety,
bounded memory use, and the anti-OOP architecture in
[CODING_CONVENTION.md](CODING_CONVENTION.md). Read [CODEBASE.md](CODEBASE.md)
and [CI_CD_PIPELINE.md](CI_CD_PIPELINE.md) before touching the binding, the
compatibility layer, or the engine; report a defect per [SECURITY.md](SECURITY.md).

## Development environment

```sh
git clone git@github.com:farbenbuilds/ventiws.git
cd ventiws
nix develop
pnpm install
```

`nix develop` pins pnpm 12.4.2 and Zig 0.17.1 from zig-overlay on
`nixos-unstable`, and supplies Node.js from nixpkgs. On musl hosts use
`nix develop .#musl`; the checked-in `.envrc` selects it under `direnv`.
Without Nix, install Node.js 22.23.4 or newer (24.22.1 and 26.12.1 are the
fixed patches in those release lines), pnpm 12.4.2, and Zig 0.17.1. CI runs
Node 24.22.1, pnpm 12.4.2, and Zig 0.17.1. The first `pnpm build:binding`
fetches and builds the pinned Tachyon and `napi-zig` sources into
`.zig-cache/` and `zig-pkg/`; later builds are incremental, so leave both
alone. Cross-compile with `zig build -Dtarget=<triple>`.

## Script contract

Run every command through pnpm. This is every script `package.json` defines,
plus `pnpm install`.

| Command                 | Tool                  | Purpose                                                                                                     |
| ----------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm install`          | pnpm                  | Install development dependencies and the `lefthook` hooks                                                   |
| `pnpm build`            | napi-zig, tsdown, tsc | Build both native addons, bundle `dist/`, finalize exports, then check the declarations                     |
| `pnpm build:binding`    | napi-zig              | Build the public codec addon and the development engine addon                                               |
| `pnpm dev`              | tsdown                | Rebuild the TypeScript bundle in watch mode                                                                 |
| `pnpm test`             | vitest                | Rebuild the addon, then every suite serially                                                                |
| `pnpm test:watch`       | vitest                | Rebuild the addon, then rerun on change                                                                     |
| `pnpm test:compat`      | vitest                | The `ws` conformance suite in `tests/conformance`                                                           |
| `pnpm bench`            | node                  | Echo throughput across the facade, `ws`, the engine route, uWebSockets.js, and Socket.IO; `--gate` verdicts |
| `pnpm typecheck`        | tsc                   | `tsconfig.json` then `tsconfig.test.json`, no emit                                                          |
| `pnpm typecheck:dist`   | tsc                   | Built declarations through the `exports` map; needs `tsdown`                                                |
| `pnpm lint`             | oxlint, node          | Lint, then `scripts/check-conventions.mjs`                                                                  |
| `pnpm lint:fix`         | oxlint                | Apply the safe lint fixes                                                                                   |
| `pnpm format`           | oxfmt                 | Format TypeScript, JSON, and Markdown                                                                       |
| `pnpm format:check`     | oxfmt                 | Verify formatting without writing                                                                           |
| `pnpm finalize:exports` | node                  | Add the `types` and Bun named-runtime conditions `tsdown` omits                                             |
| `pnpm build:bindings`   | node                  | Build the selected platform package(s) into `npm/`; pass `--platform=<suffix>`                              |
| `pnpm stage:publish`    | node                  | Assemble `npm/ventiws` and verify every declared platform is present                                        |
| `pnpm bump`             | node                  | Advance the version by a `--release <kind>` directive or dispatch inputs                                    |
| `pnpm release`          | node                  | Tag the version the tree carries by hand, for recovery                                                      |
| `pnpm prepublishOnly`   | pnpm                  | Run `pnpm build` before publishing                                                                          |

`pnpm build:binding` produces `zig-out/lib/ventiws.node` for the published
codec surface and `zig-out/lib/ventiws-engine.node` for tests and the engine
benchmark row. Release builds run `scripts/build-bindings.mjs` with
`--release=safe` and `-Dengine-addon=false`; the engine artifact is never
published or copied into `dist/`. See ADR 0003.

`tsdown` rewrites the `exports` map on every build, so `finalize:exports` adds
the `types` and `bun` conditions as a separate step before `typecheck:dist`.
`pnpm build` runs both, and `pnpm bench` needs `pnpm build` first because the
facade leg loads the built bundle.

Before every commit run:

```sh
pnpm lint
pnpm format:check
pnpm exec lefthook run pre-commit --all-files
```

`lefthook` also runs on a normal `git commit` against the staged files. Apply
fixes with `pnpm lint:fix` and `pnpm format`, never with `--no-verify`.

`pnpm lint` also loads the vendored anti-slop plugin under
`tools/oxlint/anti-slop/`. Every evidence rule is enforced at `error`, so a
finding fails the gate; fix the code or split the module. Do not delete the
plugin or silence a rule to get to green.

## Requirements

[CODING_CONVENTION.md](CODING_CONVENTION.md) states the style in full. What a
reviewer checks:

- No classes, `this`, `extends`, or prototype mutation in either language.
  Constructor-shaped exports are functions returning explicit state records.
- Every source file near or below 150 lines, split by responsibility at the first
  sign of a second concern. Guard clauses and early returns, `switch` over nested
  conditionals, no allocation on hot paths.
- Every peer-controlled length, count, and queue capped; exhaustion is a typed
  error or backpressure, never growth. Peer data reaches JavaScript as a copy.
- The published npm package declares no npm runtime dependency. Native pins live
  in `build.zig.zon` (`tachyon` and `napi_zig`); `zslay` arrives transitively
  through Tachyon, so there is no second copy or direct root pin. Upstream
  `napi-zig` is pinned by commit and Tachyon by tag plus hash; update
  [docs/forks.md](docs/forks.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
  with any pin change. No first-party fork is carried today. A public type is
  declared once and re-exported, and generated `.d.ts` output is never
  hand-edited.
- `tsconfig.json` runs in `strict`, and a compiler option is never weakened to
  land a change. Types stay readable: explicit unions, a named alias for every
  non-trivial inline shape, generics no deeper than one parameter and one
  constraint, and no conditional, recursive, or `infer`-driven computation.
  Variants are discriminated unions, never optional-field soup or sentinel
  strings, and a numeric engine status is mapped to the `as const` union in
  `src/types/status.ts` before it reaches a consumer.
- Public option, event, and method names match `ws` exactly. Where `ws` is
  ambiguous, record the decision, and update the affected row of
  [COMPATIBILITY.md](COMPATIBILITY.md), in the same pull request. A silent
  divergence is a defect.

## Testing

- [tests/README.md](tests/README.md) is the test map: one behavior owner per
  layer, the conformance and Autobahn suites as oracles, and table-driven files
  instead of one file per case. Extend the owning table rather than adding a
  near-duplicate suite.
- Every behavior change ships with a vitest test in the owning layer, and a bug
  fix ships with a regression test that fails before the fix. A boundary change covers retained
  inbound payloads, borrowed outbound buffers, exactly-once `close`, stale
  handle access, and capacity exhaustion. A consumer-facing type change keeps
  `tests/types/consumer.ts` compiling and `pnpm typecheck:dist` passing, the
  latter resolving the built bundle through the package `exports` map.
- `ws` compatibility tests run the same scenario against both libraries and
  compare observable behavior; `ws` is a devDependency and is never shipped.
- A protocol change needs the Autobahn suite, which `autobahn.yml` starts for a
  Zig, build-manifest, public-TypeScript, harness, or toolchain change. Its matrix
  runs the pinned action over the full selection against
  `tests/autobahn/echo-server.mjs`.
- Zig unit tests live in the repository-root `tests/` tree, one
  `<module>_test.zig` per testable module under
  `tests/{channel,codec,ffi,server,socket}/**`, aggregated by `tests/root.zig`
  and entered through the root `engine_tests.zig`. Run them with
  `zig build test`. The engine-coupled `session` and `connections` modules keep
  their coverage in `tests/binding/`. When a unit under test allocates, use a
  leak-detecting allocator.
- Zig formatting covers `src`, `tests`, `build.zig`, and `engine_tests.zig` with
  `zig fmt --check --exclude zig-pkg src tests build.zig engine_tests.zig`.
- Performance work cites measured numbers from `pnpm bench` on a quiet host with
  the `ws` baseline from the same run, and labels estimates as estimates.
  [docs/performance.md](docs/performance.md) describes the legs, the fairness
  rules, and the durable `benchmark-data` history.

## Pull requests

Explain the compatibility, ownership, or performance invariant being changed, and
give the commands you ran and their results, measured numbers separate from
expectations. Fill out [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md) and keep
commits to [.github/COMMIT_CONVENTION.md](.github/COMMIT_CONVENTION.md).

After every change, update the [developer wiki](https://github.com/farbenbuilds/ventiws/wiki)
so its pages stay accurate. Agents and human contributors share this obligation;
agent prompts are maintained separately, and wiki pages are not part of the
release artifact.

## Dependency updates

Native dependencies are pinned by hash in `build.zig.zon`: change the pin,
regenerate the `zon2nix` files, update [docs/forks.md](docs/forks.md) and the
matching row of [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) in the same
commit, rebuild from a clean cache so a stale artifact cannot hide an ABI change,
and run the conformance suite plus Autobahn. Tachyon owns the transitive `zslay`
pin. Development dependencies follow the pnpm lockfile. Never edit `zig-pkg/**`.

## Releasing

1. Merge the work. `bump.yml` advances the version, writing `package.json`,
   `build.zig.zon`, `README.md`, and the `CHANGELOG.md` section for that merge's
   commits; commits it; and pushes the `v<version>` tag. A merge labeled
   `release:skip` stops at the merge and writes none of it.
   `.github/workflows/publish.yml` then builds all six platform addons across
   six native build slots, checks the tag against `package.json`
   (`scripts/check-release-tag.mjs`), bundles Windows x64 into the main package,
   publishes the five bindings before the main package, promotes `latest`, and
   writes the GitHub Release.
2. Pass lint, format, typecheck, unit, and build, then run the `ws` conformance
   suite and Autobahn and retain the benchmark report.
3. Verify [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) against the shipped
   artifacts.

The version commit and tag are pushed with the release app's installation token
rather than `GITHUB_TOKEN`: the app is on `main`'s required-review bypass list,
and a `GITHUB_TOKEN` tag push starts no workflow run. The app is a one-time
maintainer step: create a GitHub App with `Contents: Read and write` and no
webhook, install it on this repository only, add it to the `main`
branch-protection bypass list, then store its Client ID as the
`RELEASE_APP_CLIENT_ID` repository variable and its private key as the
`RELEASE_APP_PRIVATE_KEY` secret. `pnpm release` (`scripts/tag-release.mjs`)
pushes the tag by hand and remains the recovery path for a run that failed
before its tag.

The publish is not transactional: a failure part way leaves the earlier packages
on the registry. `napi-zig publish` treats an already-published version as a
skip rather than an error, so re-running the same tag is safe, but a release
that half-succeeded is repaired by re-running the tag workflow. The manual
dispatch is only for versions already present on all six packages.

### What the next version is

A version the tree states that has no `v<version>` tag yet is the release as
written: an authored `1.0.0-beta` publishes as `1.0.0-beta`, and an authored
`1.0.0` or `2.0.0` publishes exactly that. The transition below only runs once
the version has shipped, so every later merge is a new release.

With no directive a prerelease advances its counter (`1.0.0-alpha.12` ->
`1.0.0-alpha.13`), and a stable version starts the next patch's train
(`1.0.0` -> `1.0.1-alpha.0`). A pull request directs the step with
`release:<kind>` labels -- or suppresses it with `release:skip` -- and a base
label combines with a prerelease label:

| Label                                               | Result                                                                                    |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `release:alpha` / `release:beta` / `release:rc`     | Continue that train, or switch to it: `1.0.0-alpha.12` + `release:beta` -> `1.0.0-beta.0` |
| `release:stable`                                    | Drop the prerelease: `1.0.0-beta.3` -> `1.0.0`                                            |
| `release:patch` / `release:minor` / `release:major` | Bump the base from a stable version: `1.0.0` -> `1.0.1`, `1.1.0`, `2.0.0`                 |
| a base label plus a prerelease label                | Start the new base in that train: `release:major` + `release:beta` -> `2.0.0-beta.0`      |
| `release:skip`                                      | Merge without releasing: no version, commit, or tag is written                            |

A base bump from inside a train stays in that train unless `release:stable` is
also set; a prerelease label on a stable version targets the next patch.
`release:skip` wins over any other directive, so a docs-only merge can land
with nothing published. A merge with no release label still releases: use the
skip label when that is not wanted.

Every publish then promotes all five bindings and `ventiws` to the `latest`
dist-tag, prerelease or not. The workflow checks that all six versions exist
before changing any tag, confirms each binding tag, and moves `ventiws` last.
Each package's trusted publisher must allow dist-tag management over OIDC.
If a publish succeeded but promotion failed, repair the existing version without
rebuilding or republishing it:

```sh
gh workflow run publish.yml -f version="$VERSION"
```

Use the version that is already present on npm for all six packages, and run
this after any active tag publish has finished. The manual run uses the same
`npm` environment and npm 12.2.0 client, does not rebuild or republish, and
checks version availability before it changes any dist-tag.

Without a pull request -- a direct push, or a run by hand -- the same directive is
a pair of dispatch inputs:

```sh
gh workflow run bump.yml -f base=minor -f preid=stable
```

`node scripts/next-version.mjs <version> <kind...>` prints any transition, and
`tests/tooling/version.test.ts` holds the table and the three versioned surfaces
together.

The publish job holds no npm secret. `id-token: write` is the whole credential,
because each of the six packages has a trusted publisher on npm naming
`publish.yml` and the `npm` environment. All six need the record, the five
binding packages included: a missing one fails the publish at that package with
`ENEEDAUTH`, before the main package is reached. npm requires an interactive 2FA
challenge to configure one and refuses a bypass-2FA token, so it is a maintainer
step:

```sh
for p in ventiws @ventiws/binding-linux-x64-gnu @ventiws/binding-linux-arm64-gnu \
         @ventiws/binding-linux-x64-musl @ventiws/binding-darwin-x64 @ventiws/binding-darwin-arm64; do
  npm trust github "$p" --file publish.yml --repo farbenbuilds/ventiws --env npm --allow-publish --yes
done
```

npm allows several trusted publishers per package and can only attach one to a
package that already exists, which is why the first release had to use a token.
Windows x64 needs no trusted publisher of its own: its addon is built on
`windows-2025`, smoke-tested by that shard, and bundled into the main `ventiws`
package.

A release publishes six packages: `ventiws` plus the five optional binding
packages. A platform that fails to build fails the release rather than shipping a
version that cannot be installed on it, which is what `pnpm stage:publish` checks
for and what makes the per-shard upload a gate rather than a convenience.

The same run then creates the GitHub Release, with the changelog sections between
this tag and the previous one as its notes, marked a prerelease while the version
carries a prerelease component. It is a separate job that needs the publish
result: a release page for a version that is not on the registry advertises an
install that fails, which is worse than no page.

The registry takes about three minutes to make a newly published version
readable. Verifying with `npm view` in that window reports the previous version
and reads as a failed publish, so check with `npm view <pkg> versions
--prefer-online` and do not treat a 404 on a new version as a failure.
