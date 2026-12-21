# ventiws - Agent Directory

Ownership map, role roster, and handoff contract for coding agents. `AGENTS.md`
is the canonical rule set; `SKILL.md` maps installed skills; this document
assigns scopes and describes handoffs.

## Harness surfaces

The same ten role names exist in every harness. Role names never carry a
project prefix.

| Surface               | Path                                                                                     | Purpose                                            |
| --------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------- |
| OpenCode specialists  | `.opencode/agents/<name>.md`                                                             | OpenCode role definitions                          |
| Codex agents          | `.codex/agents/<name>.toml`                                                              | Codex role definitions                             |
| Codex workflow        | `.codex/TEAM_WORKFLOW.md`                                                                | Codex team procedure and handoffs                  |
| Claude Code subagents | `.claude/agents/<name>.md`                                                               | Claude Code role definitions                       |
| Claude Code guidance  | `CLAUDE.md`, `.claude/CLAUDE.md`                                                         | Claude Code entry points                           |
| Antigravity agents    | `.agents/agents/<name>.md`                                                               | Antigravity role definitions                       |
| Shared skills         | `.agents/skills/<name>/SKILL.md`                                                         | Skill pack pinned by `skills-lock.json`            |
| Graphify OpenCode     | `.opencode/skills/graphify/`, `.opencode/plugins/graphify.js`                            | Skill and reminder plugin                          |
| Graphify Codex        | `.codex/skills/graphify/`, `.codex/hooks.json`                                           | Skill and PreToolUse hook                          |
| Graphify Claude       | `.claude/skills/graphify/`, `.claude/settings.json`                                      | Skill and PreToolUse hooks                         |
| Graphify Antigravity  | `.agents/skills/graphify/`, `.agents/rules/graphify.md`, `.agents/workflows/graphify.md` | Skill, always-on rule, workflow                    |
| Graphify MCP          | `.opencode/opencode.json`, `.codex/config.toml`, `.mcp.json`, `.agents/mcp_config.json`  | Project-scoped graph MCP entries; no global writes |
| Wiki rule             | `.agents/rules/wiki.md`                                                                  | Always-on wiki upkeep rule                         |
| Integration scripts   | `scripts/install_graphify_integrations.sh`, `scripts/check_graphify_integrations.sh`     | Refresh and verify graphify wiring                 |

Claude Code reads `.claude/agents/` automatically. Every definition uses
`model: inherit` and preloads the project `graphify` skill. The `architect`,
`reviewer`, and `refactor-auditor` roles restrict `tools` to `Read`, `Grep`,
`Glob`, and `Bash`; their Codex definitions use read-only sandboxing and their
OpenCode definitions deny edits. Their Antigravity definitions use the
read-only `view_file`, `grep_search`, and `run_command` tool set. Read-only
roles stay read-only: they never edit, commit, push, tag, publish, or open pull
requests.

Claude Code reads the project `.mcp.json`; Google Antigravity supports the
workspace-scoped `.agents/mcp_config.json`. Both are project-scoped: never
write user-global Antigravity MCP configuration.

## Roster

| Agent                         | Area                                                                                 | Owned paths                                                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `architect`                   | Read-only planning, acceptance criteria, ownership routing                           | Affected paths; no edits                                                                                                                                                                                                                                      |
| `developer`                   | Implementation coordination and cross-cutting slices; root and agent docs            | Assigned slice; root/agent docs when scoped                                                                                                                                                                                                                   |
| `reviewer`                    | Read-only independent quality gate                                                   | Any changed file; no edits                                                                                                                                                                                                                                    |
| `integrator`                  | Orchestration, finding routing, final verification, authorized wiki publishing       | Affected paths through owners                                                                                                                                                                                                                                 |
| `compat-conformance-engineer` | vitest suite, `ws` behavioral conformance, boundary lifetimes, Autobahn reporting    | `tests/**` except the Zig unit suites owned by `zig-protocol-engineer`, `.github/workflows/autobahn.yml`                                                                                                                                                      |
| `dod-performance-engineer`    | Data layout, bounded queues, hot paths, benchmark evidence and performance baselines | `bench/**`, `docs/addon-size.md`, `docs/performance.md`, performance-focused engine layout slices                                                                                                                                                             |
| `napi-bridge-engineer`        | `napi-zig` ABI, addon loading, build graph, packaging, lockfiles, CI except Autobahn | `build.zig`, `build.zig.zon`, generated `.zon.*`, `flake.nix`, `flake.lock`, `package.json`, lockfile, `.github/workflows/**` except `autobahn.yml`, `scripts/build-bindings.mjs`, `src/builds/**`, `src/lib.zig`, `src/binding/**`, `src/engine_exports.zig` |
| `refactor-auditor`            | Read-only anti-OOP, size, comment-budget, naming, control-flow, and dependency audit | Any changed file; no edits                                                                                                                                                                                                                                    |
| `ts-api-architect`            | `ws`-compatible TypeScript surface, public types, options, events, examples          | `src/compat/**`, `src/types/**`, `src/protocol/**`, `src/index.ts`, `examples/**`, `examples/README.md`                                                                                                                                                       |
| `zig-protocol-engineer`       | RFC 6455 protocol semantics in Zig and engine test suites                            | `src/engine/**`, `engine_tests.zig`, `tests/root.zig`, `tests/{channel,codec,ffi,server,socket}/**`                                                                                                                                                           |

## Delivery rules

1. Follow architect -> developer -> reviewer -> integrator for non-trivial
   work. Small documentation-only changes may combine architect and developer
   while retaining integrator verification.
2. Keep one owner per pull request scope and one writer per file.
3. Tests first: the architect names required regression tests; the developer
   writes or updates a failing regression test and confirms it fails for the
   intended reason (RED), implements minimally to GREEN, then runs the full
   checks. The reviewer rejects behavior changes without a failing regression
   test and RED/GREEN evidence.
4. The architect is read-only and produces scope, owners, wiki pages,
   acceptance criteria, risks, and checks.
5. The developer reports changed files, test evidence with RED/GREEN results,
   wiki pages, commands actually run, and unresolved risks. Never claim an
   unrun check passed.
6. The reviewer is read-only and reports severity-ranked findings with file and
   line references, or gives an explicit clean verdict.
7. The integrator routes findings to owners, re-reviews changed areas, and
   verifies the final combined diff, required checks, wiki synchronization, and
   review findings.
8. Cross-scope changes are handed to the owning agent instead of edited in the
   same pass.
9. No agent commits, pushes, tags, or opens a pull request unless the user
   explicitly asked. The integrator publishes the wiki only with explicit
   authorization.

## Wiki upkeep

After any update, update the wiki to stay true and up to date; check and
synchronize affected wiki pages.

- The architect lists affected wiki pages in the brief.
- The developer checks and synchronizes affected wiki pages in the same change.
- The reviewer checks wiki accuracy, including stale, missing, duplicated, or
  empty edits.
- The integrator owns wiki publishing with explicit authorization, verifies the
  wiki revision after publishing, and records it.
- No duplicate or empty edits. Read-only roles identify, check, or verify wiki
  work but never edit or publish.

## Graph-first rule

When `graphify-out/graph.json` exists, start every codebase or architecture
question with `graphify query "<question>"` before broad searches or source
reads. Use `graphify path`, `graphify explain`, `graphify affected`, and
`graphify god-nodes` for relationships and impact, and pass the rule into every
subagent prompt. Run `graphify update .` after code changes. `graphify-out/**`
is generated and gitignored; never hand-edit or commit it. The project wiki is
separate from generated `graphify-out/wiki/**`.

## Skill coverage

| Skill                                                                        | Loaded by                                                             |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `using-agent-skills`                                                         | Every role                                                            |
| `graphify`                                                                   | Every role                                                            |
| `test-driven-development`                                                    | architect, developer, reviewer, integrator, all domain specialists    |
| `codebase-design`                                                            | architect, reviewer, integrator, refactor-auditor, ts-api-architect   |
| `improve-codebase-architecture`                                              | architect, reviewer, integrator, refactor-auditor                     |
| `grilling`, `grill-me`                                                       | architect, integrator                                                 |
| `domain-modeling`                                                            | architect, reviewer, ts-api-architect                                 |
| `thermo-nuclear-code-quality-review`                                         | reviewer, refactor-auditor                                            |
| `ponytail`                                                                   | architect, developer, dod-performance-engineer                        |
| `install-anti-slop`                                                          | developer, reviewer, integrator, refactor-auditor                     |
| `pragmatic-functional-programming`                                           | zig-protocol-engineer, napi-bridge-engineer                           |
| `typescript-expert`, `typescript-advanced-types`, `tsdown`                   | ts-api-architect                                                      |
| `api-and-interface-design`, `source-driven-development`                      | ts-api-architect, napi-bridge-engineer                                |
| `dod`, `performance-optimization`, `observability-and-instrumentation`       | dod-performance-engineer                                              |
| `zig-0-17`, `zig-best-practices`, `zig-testing`, `zig-tiger-style`           | zig-protocol-engineer, napi-bridge-engineer, dod-performance-engineer |
| `nix-best-practices`                                                         | napi-bridge-engineer                                                  |
| `security-and-hardening`, `debugging-and-error-recovery`                     | developer, all domain specialists                                     |
| `context7`, `documentation-and-adrs`, `deprecation-and-migration`            | ts-api-architect, developer                                           |
| `git-workflow-and-versioning`, `shipping-and-launch`, `ci-cd-and-automation` | integrator, developer, napi-bridge-engineer                           |

## Required checks

Documentation, agent, and harness changes:

```sh
sh scripts/check_graphify_integrations.sh
pnpm lint
pnpm format:check
pnpm exec lefthook run pre-commit --all-files
```

Implementation changes also require the commands in `AGENTS.md` and
`CONTRIBUTE.md`, including the focused failing test first, `pnpm test`,
`pnpm typecheck`, `zig build test`, and
`zig fmt --check --exclude zig-pkg src tests build.zig engine_tests.zig` when
Zig or addon code changes.
