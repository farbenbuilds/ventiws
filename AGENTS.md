# AGENTS.md

ventiws is a pre-alpha Node.js native addon: a drop-in `ws` replacement whose
protocol engine is the first-party Tachyon Zig engine, reached through
`napi-zig`. TypeScript owns the public surface and types; Zig owns engine
parsing, buffers, and backpressure.

This file owns the canonical rules for every coding agent and the current
commands. Human guides are documented separately; link to them instead of
restating them.

## Authoritative guides

| Question                                        | Owner                                            |
| ----------------------------------------------- | ------------------------------------------------ |
| Architecture, layout, boundary contracts        | [CODEBASE.md](CODEBASE.md)                       |
| Implemented behavior and compatibility evidence | [COMPATIBILITY.md](COMPATIBILITY.md)             |
| Style, naming, purity, and comments             | [CODING_CONVENTION.md](CODING_CONVENTION.md)     |
| Install, tests, PRs, release                    | [CONTRIBUTE.md](CONTRIBUTE.md)                   |
| CI jobs, platforms, workflows                   | [CI_CD_PIPELINE.md](CI_CD_PIPELINE.md)           |
| Threat model and private reporting              | [SECURITY.md](SECURITY.md)                       |
| Decisions                                       | [docs/adr/](docs/adr)                            |
| Roster, ownership, and handoffs                 | [AGENT_DIRECTORY.md](AGENT_DIRECTORY.md)         |
| Installed skills and routing                    | [SKILL.md](SKILL.md)                             |
| License obligations                             | [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |
| Dependency pins and forks                       | [docs/forks.md](docs/forks.md)                   |

When prose and the tree disagree, `package.json`, `tsconfig.json`,
`flake.nix`, and `src/` are authoritative. Root guides and `docs/**` are owned
by the documentation developer; route changes there through that owner.

## Current state

`build.zig` delegates to `src/builds/orchestrator.zig` and wires a codec addon
and a development engine addon through `napi_zig.addLib`. `src/lib.zig` exposes
the codec and engine status functions; `src/binding/**` resolves the addons;
`src/compat/**`, `src/types/**`, and `src/protocol/**` own the public `ws`
surface; `src/engine/**` owns the Tachyon-backed Zig engine; the root `tests/`
Zig suites (`tests/{channel,codec,ffi,server,socket}/**`, aggregated by
`tests/root.zig` and entered through `engine_tests.zig`) own the Zig unit
tests; and `src/logging/**` is reached through the `ventiws/logging` subpath.
See [CODEBASE.md](CODEBASE.md) for the full module map rather than duplicating
it here.

`pnpm lint` runs Oxlint with the vendored anti-slop rules plus
`scripts/check-conventions.mjs`, which enforces the line, comment, naming, and
emoji budgets. The pinned `ws` and `@types/ws` devDependencies back the
conformance suite in `tests/conformance/`.

The current flake pins Zig 0.17.1 from zig-overlay on `nixos-unstable` and
remains the build toolchain; `zig-0-17` and `zig-tiger-style` are installed
from `zigcc/skills` through the pinned skills CLI for the Zig 0.17 transition
documented by the native PR.

## Commands

Use pnpm, not direct binaries. The shell normally runs inside `nix develop`
(musl hosts: `nix develop .#musl`; `.envrc` selects it under direnv).

| Task                   | Command                                                                  |
| ---------------------- | ------------------------------------------------------------------------ |
| Environment            | `nix develop`                                                            |
| Install                | `pnpm install`                                                           |
| Build addon and bundle | `pnpm build`                                                             |
| Build addon only       | `pnpm build:binding`                                                     |
| Watch bundle           | `pnpm dev`                                                               |
| Lint                   | `pnpm lint` (`pnpm lint:fix` to fix)                                     |
| Format check           | `pnpm format:check` (`pnpm format` to write)                             |
| All tests              | `pnpm test` (rebuilds the binding first)                                 |
| Watch tests            | `pnpm test:watch`                                                        |
| Single test            | `pnpm exec vitest run tests/<file>.test.ts`                              |
| Typecheck              | `pnpm typecheck` (`typecheck:dist` after build)                          |
| Zig unit tests         | `zig build test`                                                         |
| Zig formatting         | `zig fmt --check --exclude zig-pkg src tests build.zig engine_tests.zig` |
| All hooks              | `pnpm exec lefthook run pre-commit --all-files`                          |
| Graphify parity        | `sh scripts/check_graphify_integrations.sh`                              |

Build caches and pinned packages live in `.zig-cache/` and `zig-pkg/`; do not
delete them casually. Cross-compile with `zig build -Dtarget=<triple>`.

## Non-negotiable rules

- Zero OOP in both languages: no `class`, `this`, `extends`, or prototype
  mutation. Constructor-shaped exports return explicit state records.
- Guard clauses and early returns; `switch` over nested `if`/`else` ladders.
- Split by responsibility; keep source files near or below 150 lines.
- Comments explain why in one or two sentences and never narrate the code.
  [CODING_CONVENTION.md](CODING_CONVENTION.md) owns the full budget.
- Naming: TS files `kebab-case`, TS identifiers `camelCase`; Zig files,
  functions, and variables `snake_case`; Zig types `PascalCase`.
- Native runtime pins are limited to `tachyon` and `napi_zig`; Tachyon supplies
  the transitive `zslay` codec. `ws` is a devDependency and compatibility
  contract only.
- Never edit `zig-pkg/**` or generated `.d.ts` output. Dependency pins and any
  first-party fork changes are documented in [docs/forks.md](docs/forks.md).
- Hot paths allocate nothing; peer-controlled lengths are bounded and capped.
- No emojis in code, docs, issue forms, or commit messages.
- Tests first: load `test-driven-development` before behavior changes; add or
  update a failing regression test and confirm it fails for the intended reason
  (RED); implement minimally, then confirm it passes (GREEN) and run the full
  required checks.
- When behavior changes, check and synchronize affected wiki pages.

## Wiki upkeep

The project wiki is the published companion documentation for users and
contributors. After any update, update the wiki to stay true and up to date;
check and synchronize affected wiki pages.

- Every agent checks whether its change affects wiki pages and lists those
  pages in its handoff; the developer synchronizes them in the same change.
- No duplicate or empty edits: update the exact affected pages, and never add
  duplicate pages, placeholder pages, or no-op edits.
- The reviewer checks wiki accuracy, including stale, missing, duplicated, or
  empty edits, and rejects inaccurate wiki changes.
- The integrator owns wiki publishing and may publish only with explicit
  authorization; after publishing, the integrator verifies the wiki revision
  and records it in the handoff.
- Read-only roles stay read-only: they identify, check, or verify wiki work,
  but never edit or publish the wiki.

`graphify-out/**`, including generated `graphify-out/wiki/**`, is generated
output: never hand-edit or commit it. Refresh it with `graphify update .`.

## Agent skills and harnesses

- `.agents/skills/**` is the shared skill pack pinned by `skills-lock.json`
  (version 2, folder hashes). Install pinned upstream skills with the skills
  CLI (`nix develop -c pnpm dlx skills@1.12.1 add ... --agent antigravity
  --copy`); never hand-edit installed skills. Commit the lockfile and skill
  tree together. `.agents/skills/graphify/**` and the platform graphify copies
  are installed by the graphify CLI.
- [SKILL.md](SKILL.md) maps the pack to work. [AGENT_DIRECTORY.md](AGENT_DIRECTORY.md)
  owns the ten-role roster and ownership map.
- The same ten role names exist in all four harnesses: OpenCode
  (`.opencode/agents/**`), Codex (`.codex/agents/**`), Claude Code
  (`.claude/agents/**`), and Google Antigravity (`.agents/agents/**`). Keep
  them aligned. `architect`, `reviewer`, and `refactor-auditor` are read-only
  in every harness.
- Every role prompt follows the graph-first rule, the test-first RED/GREEN
  workflow, the `architect -> developer -> reviewer -> integrator` sequence,
  and the wiki upkeep rule.
- Graphify is wired into every harness: `.opencode/skills/graphify` plus
  `.opencode/plugins/graphify.js`; `.codex/skills/graphify` plus
  `.codex/hooks.json`; `.claude/skills/graphify` plus `.claude/settings.json`;
  and `.agents/skills/graphify` plus `.agents/rules/graphify.md` and
  `.agents/workflows/graphify.md`. MCP is configured in
  `.opencode/opencode.json`, `.codex/config.toml`, the Claude project
  `.mcp.json`, and the Antigravity workspace `.agents/mcp_config.json`; scripts
  must not write user-global Antigravity config. Refresh with
  `sh scripts/install_graphify_integrations.sh` and verify with
  `sh scripts/check_graphify_integrations.sh`. Do not hand-edit installed
  copies.
- Graph-first: when `graphify-out/graph.json` exists, start every codebase or
  architecture question with `graphify query "<question>"` before broad
  searches or source reads. Use `graphify path "<A>" "<B>"`, `graphify
  explain "<concept>"`, `graphify affected "<node>"`, and `graphify god-nodes`
  for relationships and impact. Read `graphify-out/GRAPH_REPORT.md` only for
  broad architecture review. Pass this rule into every subagent prompt, and
  run `graphify update .` after code changes. `graphify-out/` is generated and
  gitignored.

## Agent Team Workflow

The [Agent Team Workflow](AGENT_DIRECTORY.md) owns the detailed ownership map
and handoff contract. For each non-trivial change run the phases in order:
architect -> developer -> reviewer -> integrator. Do not start implementation
before the Architect handoff exists.

- Architect is read-only: read the request and applicable subsystem documents,
  define acceptance criteria including required failing tests, name affected
  files and wiki pages, assign one writer per file, list dependencies and
  verification commands. Do not edit or delegate recursively.
- Developer implements only the assigned slice. Write the failing regression
  test first and record its intended RED failure, then implement to GREEN, run
  the full checks, check and synchronize affected wiki pages, and report
  changed files, test evidence, checks, and risks. Do not self-approve.
- Reviewer is read-only and independent: review the diff against the brief,
  repository rules, edge cases, and tests. Reject behavior changes without a
  failing regression test and RED/GREEN evidence. Check wiki accuracy and
  report duplicate or empty edits. Report findings with severity and
  file/line locations, or give an explicit clean verdict.
- Integrator orchestrates, enforces one writer per file, routes findings back
  to the owning developer, re-reviews changed areas, and verifies the final
  diff, required checks, wiki synchronization, and review findings. The
  integrator owns wiki publishing with explicit authorization, verifies the
  wiki revision after publishing, and records it. Do not delegate overlapping
  slices or recursively spawn agents for a roster role.
- Small documentation-only changes may combine the architect and developer
  phases while retaining integrator review.

Keep handoffs concise: architect sends scope, owners, wiki pages, acceptance,
and checks; developer sends changes, RED/GREEN evidence, wiki pages, checks,
and risks; reviewer sends findings or a clean verdict; integrator sends the
final summary, wiki revision, and validation status.

## Workflow notes

- Commits follow Conventional Commits (`.github/COMMIT_CONVENTION.md`).
  Scopes: `compat`, `binding`, `types`, `codec`, `protocol`, `engine`,
  `build`, `deps`, `docs`, `ci`, `autobahn`, `lint`, `format`, `style`.
- Before every commit run `pnpm lint`, `pnpm format:check`, and
  `pnpm exec lefthook run pre-commit --all-files`; never bypass hooks with
  `--no-verify`. Do not commit, push, tag, or open a PR unless explicitly
  asked.
- `ws` behavior is the compatibility contract. Check pinned `ws` source or
  tests before choosing a shape, and test both implementations.
- Release, publish, benchmark, and version rules live in
  [CONTRIBUTE.md](CONTRIBUTE.md), [CI_CD_PIPELINE.md](CI_CD_PIPELINE.md), and
  [docs/performance.md](docs/performance.md). Do not duplicate them here.
- Graphify was installed at project scope for OpenCode, Codex, Claude Code,
  and Google Antigravity. `graphify-out/` is generated and untracked; a
  missing graph means the MCP server has no default graph until `/graphify .`
  or `graphify update .` creates one.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:

- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
